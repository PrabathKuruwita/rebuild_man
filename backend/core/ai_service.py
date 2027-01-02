"""
AI/OCR Service for processing uploaded documents and extracting need items.
This service uses Google's Gemini AI model to extract structured data from documents.
"""

import json
import logging
import urllib.error
import urllib.parse
import urllib.request
from typing import Dict, List
import PyPDF2
from django.conf import settings

logger = logging.getLogger(__name__)

GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
# Shorter than the 60 seconds the website waits, so the admin sees the real reason
GEMINI_TIMEOUT = 50


class AIProcessingError(Exception):
    """A problem the admin can be told about. Technical details go to the log."""


def ask_gemini(prompt: str) -> str:
    """Send a prompt to Google's Gemini model and return its JSON answer as text."""
    if not settings.GEMINI_API_KEY:
        raise AIProcessingError('AI reading is not set up yet: the Gemini API key is missing on the server.')
    
    request = urllib.request.Request(
        GEMINI_URL.format(model=urllib.parse.quote(settings.GEMINI_MODEL, safe='')),
        data=json.dumps({
            'contents': [{'role': 'user', 'parts': [{'text': prompt}]}],
            'generationConfig': {'responseMimeType': 'application/json'},
        }).encode('utf-8'),
        # The key goes in a header, because addresses can end up in logs
        headers={'Content-Type': 'application/json', 'x-goog-api-key': settings.GEMINI_API_KEY},
        method='POST',
    )
    try:
        with urllib.request.urlopen(request, timeout=GEMINI_TIMEOUT) as response:
            answer = json.loads(response.read().decode('utf-8'))
    except urllib.error.HTTPError as error:
        details = error.read(2000).decode('utf-8', 'replace')
        logger.error('Gemini (%s) answered %s: %s', settings.GEMINI_MODEL, error.code, details)
        if error.code == 429:
            raise AIProcessingError('The AI service has reached its usage limit. Please try again later.')
        if error.code >= 500:
            raise AIProcessingError('The AI service is busy right now. Please try again in a few minutes.')
        raise AIProcessingError('The AI service refused the request. Please ask the system administrator to check its settings.')
    except (OSError, ValueError) as error:
        logger.error('Gemini could not be reached: %s', error)
        raise AIProcessingError('The AI service did not answer. Please try again in a few minutes.')
    
    candidates = answer.get('candidates') or [{}]
    parts = (candidates[0].get('content') or {}).get('parts') or []
    text = ''.join(part.get('text', '') for part in parts if not part.get('thought'))
    reason = candidates[0].get('finishReason')
    if reason == 'MAX_TOKENS':
        raise AIProcessingError('This document is too long for the AI to read in one go. Please split it into smaller files.')
    if not text.strip():
        logger.error('Gemini gave no text. Reason: %s, %s', reason, answer.get('promptFeedback'))
        raise AIProcessingError('The AI could not read this document. Please add the items by hand.')
    return text


class AIDocumentProcessor:
    """
    Process documents using AI to extract need items.
    """
    
    def extract_text_from_pdf(self, pdf_path: str) -> str:
        """
        Extract text content from a PDF file.
        
        Args:
            pdf_path: Path to the PDF file
            
        Returns:
            Extracted text content
        """
        try:
            with open(pdf_path, 'rb') as file:
                pdf_reader = PyPDF2.PdfReader(file)
                text = ""
                
                for page_num in range(len(pdf_reader.pages)):
                    page = pdf_reader.pages[page_num]
                    text += page.extract_text()
                
                return text.strip()
        except Exception as e:
            logger.warning('PDF could not be read: %s', e)
            raise AIProcessingError('This PDF could not be opened. It may be damaged or protected by a password.')
    
    def process_with_ai(self, text: str, organization_name: str = "") -> Dict:
        """
        Process extracted text using Gemini AI to identify need items.
        
        Args:
            text: Extracted text from document
            organization_name: Name of the organization (optional context)
            
        Returns:
            Dictionary containing extracted need items
        """
        prompt = f"""
You are an expert at analyzing hospital and organization needs documents. You extract structured data from text and classify items by priority.

You are analyzing a document from {organization_name if organization_name else 'a hospital/organization'} that contains a list of needed items for disaster relief or regular operations.

Extract all need items from the following text and return them in a structured JSON format.

For each item, identify:
1. name: The name of the item (e.g., "Saline Bottles", "Surgical Masks", "Rice")
2. priority: Classify as "CRITICAL", "ESSENTIAL", or "NICE" based on urgency
   - CRITICAL: Life-saving, emergency medical supplies, essential medicines
   - ESSENTIAL: Important operational items, basic medical supplies, food staples
   - NICE: Nice to have items, comfort items, non-urgent supplies
3. quantity_required: The numeric quantity needed
4. unit: The unit of measurement ("UNIT", "BOX", "KG", "LITER")
5. description: Any additional details or specifications
6. section: Try to categorize into sections like "Emergency Ward", "OPD", "Kitchen", "Pharmacy", etc.

Text to analyze:
{text}

Return ONLY a valid JSON object with this exact structure (no markdown, no extra text):
{{
    "sections": [
        {{
            "name": "Section Name",
            "items": [
                {{
                    "name": "Item Name",
                    "priority": "CRITICAL|ESSENTIAL|NICE",
                    "quantity_required": 100,
                    "unit": "UNIT|BOX|KG|LITER",
                    "description": "Additional details"
                }}
            ]
        }}
    ]
}}

If no clear sections are identified, use "General Needs" as the section name.
"""
        
        try:
            return json.loads(ask_gemini(prompt))
        except json.JSONDecodeError as e:
            logger.error('Gemini did not return valid JSON: %s', e)
            raise AIProcessingError('The AI gave an answer that could not be understood. Please try again.')
    
    def process_document(self, document_upload) -> Dict:
        """
        Main method to process a document upload.
        
        Args:
            document_upload: DocumentUpload model instance
            
        Returns:
            Dictionary containing extracted data
        """
        try:
            # Get the file path
            file_path = document_upload.file.path
            
            # Extract text from PDF
            text = self.extract_text_from_pdf(file_path)
            
            if not text or len(text.strip()) < 50:
                raise AIProcessingError('This PDF has almost no readable text. It may be empty or a scanned picture.')
            
            # Process with AI
            organization_name = document_upload.organization.name if document_upload.organization else ""
            result = self.process_with_ai(text, organization_name)
            
            return {
                "status": "success",
                "extracted_text_length": len(text),
                "data": result
            }
            
        except AIProcessingError as e:
            return {
                "status": "error",
                "error": str(e)
            }
    
    def create_needs_from_json(self, json_data: Dict, document_upload, approved_by=None) -> List:
        """
        Create NeedItem and Section objects from the extracted JSON data.
        
        Args:
            json_data: The structured JSON data from AI processing
            document_upload: The DocumentUpload instance
            approved_by: The admin who approved it, saved as the creator of new sections
            
        Returns:
            List of created NeedItem objects
        """
        from .models import Section, NeedItem
        
        created_items = []
        organization = document_upload.organization
        
        for section_data in clean_extracted_sections(json_data):
            # Reuse the organization's section when it already has one with this name
            section = Section.objects.filter(
                organization=organization, name__iexact=section_data['name']
            ).order_by('id').first()
            if section is None:
                section = Section.objects.create(
                    organization=organization,
                    name=section_data['name'],
                    head_of_section='',
                    created_by=approved_by,
                )
            
            for item in section_data['items']:
                created_items.append(NeedItem.objects.create(section=section, **item))
        
        return created_items


def clean_extracted_sections(json_data) -> List[Dict]:
    """
    Turn the raw AI output into values that are safe to save.
    
    The AI can return a wrong priority, unit or quantity, so nothing is trusted.
    The review screen shows this same result, so what an admin approves is what is created.
    """
    from .models import Section, NeedItem
    
    def as_text(value, model, field, default=''):
        text = str(value if value is not None else '').strip() or default
        return text[:model._meta.get_field(field).max_length]
    
    def as_choice(value, choices, default):
        value = str(value or '').strip().upper()
        return value if value in dict(choices) else default
    
    def as_quantity(value):
        try:
            return min(max(int(float(str(value).replace(',', ''))), 1), 2147483647)
        except (ValueError, OverflowError):
            return 1
    
    data = json_data.get('data') if isinstance(json_data, dict) else None
    sections = data.get('sections') if isinstance(data, dict) else None
    
    cleaned = []
    for section in sections if isinstance(sections, list) else []:
        if not isinstance(section, dict):
            continue
        raw_items = section.get('items')
        items = []
        for item in raw_items if isinstance(raw_items, list) else []:
            if not isinstance(item, dict):
                continue
            name = as_text(item.get('name'), NeedItem, 'name')
            if not name:
                continue
            items.append({
                'name': name,
                'priority': as_choice(item.get('priority'), NeedItem.PRIORITY_CHOICES, 'ESSENTIAL'),
                'quantity_required': as_quantity(item.get('quantity_required')),
                'unit': as_choice(item.get('unit'), NeedItem.UNIT_CHOICES, 'UNIT'),
                'description': as_text(item.get('description'), NeedItem, 'description'),
            })
        if items:
            cleaned.append({
                'name': as_text(section.get('name'), Section, 'name', 'General Needs'),
                'items': items,
            })
    return cleaned


# Singleton instance
_processor = None

def get_document_processor() -> AIDocumentProcessor:
    """Get or create the document processor singleton."""
    global _processor
    if _processor is None:
        _processor = AIDocumentProcessor()
    return _processor
