'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { Organization, getOrganization, updateOrganization } from '@/lib/api';
import { useAdminGuard } from '@/lib/useAuthGuard';
import StandardLoader from '@/components/StandardLoader';
import {
  FieldError,
  RequiredAsterisk,
  getFieldAriaProps,
  getFieldBorderClass,
  isValidEmail,
  isValidUrl,
} from '@/components/FormPrimitives';
import PhoneNumberInput, {
  validatePhoneNumber,
} from '@/components/PhoneNumberInput';

export default function EditOrganizationPage() {
  const { authorized, isLoading: authLoading } = useAdminGuard();
  const router = useRouter();
  const params = useParams();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    registration_number: '',
    address: '',
    district: '',
    org_type: 'HOSPITAL',
    description: '',
    phone: '',
    email_contact: '',
    website: '',
    established_year: '',
    latitude: '',
    longitude: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const districts = [
    'Colombo', 'Gampaha', 'Kalutara', 'Kandy', 'Matale', 'Nuwara Eliya',
    'Galle', 'Matara', 'Hambantota', 'Jaffna', 'Kilinochchi', 'Mannar',
    'Mullaitivu', 'Vavuniya', 'Trincomalee', 'Batticaloa', 'Ampara',
    'Kurunegala', 'Puttalam', 'Anuradhapura', 'Polonnaruwa', 'Badulla',
    'Monaragala', 'Ratnapura', 'Kegalle'
  ];

  useEffect(() => {
    if (!authorized) return;
    const id = Number(params.id);
    getOrganization(id)
      .then((org) => {
        setFormData({
          name: org.name,
          registration_number: org.registration_number,
          address: org.address || '',
          district: org.district,
          org_type: org.org_type || 'HOSPITAL',
          description: org.description || '',
          phone: org.phone || '',
          email_contact: org.email_contact || '',
          website: org.website || '',
          established_year: org.established_year ? String(org.established_year) : '',
          latitude: org.latitude !== undefined && org.latitude !== null ? String(org.latitude) : '',
          longitude: org.longitude !== undefined && org.longitude !== null ? String(org.longitude) : '',
        });
      })
      .catch(() => setError('Failed to load organization'))
      .finally(() => setLoading(false));
  }, [authorized, params.id]);

  if (authLoading || !authorized || loading) return <StandardLoader />;

  const validateField = (
    name: string,
    value: string,
  ): string | undefined => {
    switch (name) {
      case 'name':
        return value.trim() ? undefined : 'Organization name is required.';
      case 'registration_number':
        return value.trim() ? undefined : 'Registration number is required.';
      case 'district':
        return value.trim() ? undefined : 'Please select a district.';
      case 'org_type':
        return value.trim() ? undefined : 'Please select an organization type.';
      case 'description':
        if (value.length > 2000) {
          return 'Description cannot exceed 2000 characters.';
        }
        return undefined;
      case 'phone':
        return validatePhoneNumber(value, {
          required: false,
          label: 'Phone number',
        });
      case 'email_contact':
        if (value.trim() && !isValidEmail(value)) {
          return 'Please enter a valid email address.';
        }
        return undefined;
      case 'website':
        if (value.trim() && !isValidUrl(value)) {
          return 'Please enter a valid URL starting with http:// or https://.';
        }
        return undefined;
      case 'established_year':
        if (value.trim()) {
          const year = Number(value);
          const maxYear = new Date().getFullYear();
          if (isNaN(year) || year < 1800 || year > maxYear) {
            return `Enter a year between 1800 and ${maxYear}.`;
          }
        }
        return undefined;
      default:
        return undefined;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: Record<string, string> = {};
    for (const key of [
      'name',
      'registration_number',
      'district',
      'org_type',
      'description',
      'phone',
      'email_contact',
      'website',
      'established_year',
    ]) {
      const err = validateField(key, formData[key as keyof typeof formData]);
      if (err) nextErrors[key] = err;
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await updateOrganization(Number(params.id), {
        ...formData,
        org_type: formData.org_type as Organization['org_type'],
        established_year: formData.established_year ? Number(formData.established_year) : undefined,
        latitude: formData.latitude !== '' ? Number(formData.latitude) : null,
        longitude: formData.longitude !== '' ? Number(formData.longitude) : null,
      });
      router.push('/organizations');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update organization');
      setIsSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      const err = validateField(name, value);
      setFieldErrors(prev => {
        const next = { ...prev };
        if (err) next[name] = err;
        else delete next[name];
        return next;
      });
    }
  };

  const handleBlur = (name: string) => {
    const err = validateField(name, formData[name as keyof typeof formData]);
    setFieldErrors(prev => {
      const next = { ...prev };
      if (err) next[name] = err;
      else delete next[name];
      return next;
    });
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Breadcrumb */}
      <nav className="flex mb-6 text-sm">
        <Link href="/organizations" className="text-gray-500 hover:text-gray-700">
          Organization
        </Link>
        <span className="mx-2 text-gray-400">/</span>
        <span className="text-gray-900 font-medium">Edit Organization</span>
      </nav>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mb-6">Edit Organization</h1>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-6">
          {/* Organization Name */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
              Organization Name
              <RequiredAsterisk />
            </label>
            <input
              type="text"
              id="name"
              name="name"
              {...getFieldAriaProps(fieldErrors.name, 'edit-org-name-error', true)}
              value={formData.name}
              onChange={handleChange}
              onBlur={() => handleBlur('name')}
              placeholder="e.g., National Hospital Colombo"
              className={`w-full px-4 py-2 border rounded-lg focus:outline-none text-gray-900 placeholder-gray-400 ${getFieldBorderClass(
                fieldErrors.name,
                'border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent'
              )}`}
            />
            <FieldError id="edit-org-name-error" error={fieldErrors.name} />
          </div>

          {/* Registration Number */}
          <div>
            <label htmlFor="registration_number" className="block text-sm font-medium text-gray-700 mb-2">
              Registration Number
              <RequiredAsterisk />
            </label>
            <input
              type="text"
              id="registration_number"
              name="registration_number"
              {...getFieldAriaProps(
                fieldErrors.registration_number,
                'edit-org-reg-error',
                true
              )}
              value={formData.registration_number}
              onChange={handleChange}
              onBlur={() => handleBlur('registration_number')}
              placeholder="e.g., REG-2024-001"
              className={`w-full px-4 py-2 border rounded-lg focus:outline-none text-gray-900 placeholder-gray-400 ${getFieldBorderClass(
                fieldErrors.registration_number,
                'border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent'
              )}`}
            />
            <FieldError id="edit-org-reg-error" error={fieldErrors.registration_number} />
          </div>

          {/* District */}
          <div>
            <label htmlFor="district" className="block text-sm font-medium text-gray-700 mb-2">
              District
              <RequiredAsterisk />
            </label>
            <select
              id="district"
              name="district"
              {...getFieldAriaProps(fieldErrors.district, 'edit-org-district-error', true)}
              value={formData.district}
              onChange={handleChange}
              onBlur={() => handleBlur('district')}
              className={`form-select ${getFieldBorderClass(
                fieldErrors.district,
                '',
              )}`}
            >
              <option value="">Select a district</option>
              {districts.map(district => (
                <option key={district} value={district}>{district}</option>
              ))}
            </select>
            <FieldError id="edit-org-district-error" error={fieldErrors.district} />
          </div>

          {/* Address */}
          <div>
            <label htmlFor="address" className="block text-sm font-medium text-gray-700 mb-2">
              Address
            </label>
            <textarea
              id="address"
              name="address"
              rows={3}
              value={formData.address}
              onChange={handleChange}
              placeholder="Full address of the organization"
              className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-gray-900 placeholder-gray-400"
            />
          </div>

          {/* Org Type */}
          <div>
            <label htmlFor="org_type" className="block text-sm font-medium text-gray-700 mb-2">
              Organization Type
              <RequiredAsterisk />
            </label>
            <select
              id="org_type"
              name="org_type"
              {...getFieldAriaProps(fieldErrors.org_type, 'edit-org-type-error', true)}
              value={formData.org_type}
              onChange={handleChange}
              onBlur={() => handleBlur('org_type')}
              className={`form-select ${getFieldBorderClass(
                fieldErrors.org_type,
                '',
              )}`}
            >
              <option value="HOSPITAL">Hospital</option>
              <option value="CLINIC">Clinic</option>
              <option value="SCHOOL">School</option>
              <option value="NGO">NGO</option>
              <option value="CHARITY">Charity</option>
              <option value="GOVERNMENT">Government</option>
              <option value="OTHER">Other</option>
            </select>
            <FieldError id="edit-org-type-error" error={fieldErrors.org_type} />
          </div>

          {/* Description */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="description" className="block text-sm font-medium text-gray-700">
                About / Description
              </label>
              <span
                className={`text-xs tabular-nums ${
                  formData.description.length >= 2000
                    ? 'text-red-600 font-semibold'
                    : formData.description.length >= 1800
                      ? 'text-amber-600 font-medium'
                      : 'text-gray-400'
                }`}
              >
                {formData.description.length}/2000
              </span>
            </div>
            <textarea
              id="description"
              name="description"
              rows={4}
              maxLength={2000}
              {...getFieldAriaProps(
                fieldErrors.description,
                'edit-org-description-error',
                false,
              )}
              value={formData.description}
              onChange={handleChange}
              onBlur={() => handleBlur('description')}
              placeholder="Brief description of the organization, its services, and the community it serves..."
              className={`w-full px-4 py-2 border rounded-lg focus:outline-none resize-none text-gray-900 placeholder-gray-400 ${getFieldBorderClass(
                fieldErrors.description,
                'border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent',
              )}`}
            />
            <FieldError id="edit-org-description-error" error={fieldErrors.description} />
          </div>

          {/* Contact row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-2">
                Phone Number
              </label>
              <PhoneNumberInput
                id="phone"
                name="phone"
                value={formData.phone}
                onChange={(val) => {
                  setFormData(prev => ({ ...prev, phone: val }));
                  if (fieldErrors.phone) {
                    setFieldErrors(prev => {
                      const next = { ...prev };
                      delete next.phone;
                      return next;
                    });
                  }
                }}
                error={fieldErrors.phone}
                errorId="edit-org-phone-error"
              />
            </div>
            <div>
              <label htmlFor="established_year" className="block text-sm font-medium text-gray-700 mb-2">
                Year Established
              </label>
              <input
                type="number"
                id="established_year"
                name="established_year"
                min="1800"
                max={new Date().getFullYear()}
                {...getFieldAriaProps(
                  fieldErrors.established_year,
                  'edit-org-year-error',
                  false
                )}
                value={formData.established_year}
                onChange={handleChange}
                onBlur={() => handleBlur('established_year')}
                placeholder="e.g. 1952"
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none text-gray-900 placeholder-gray-400 ${getFieldBorderClass(
                  fieldErrors.established_year,
                  'border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent'
                )}`}
              />
              <FieldError id="edit-org-year-error" error={fieldErrors.established_year} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="email_contact" className="block text-sm font-medium text-gray-700 mb-2">
                Contact Email
              </label>
              <input
                type="email"
                id="email_contact"
                name="email_contact"
                {...getFieldAriaProps(
                  fieldErrors.email_contact,
                  'edit-org-email-error',
                  false
                )}
                value={formData.email_contact}
                onChange={handleChange}
                onBlur={() => handleBlur('email_contact')}
                placeholder="e.g. info@hospital.lk"
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none text-gray-900 placeholder-gray-400 ${getFieldBorderClass(
                  fieldErrors.email_contact,
                  'border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent'
                )}`}
              />
              <FieldError id="edit-org-email-error" error={fieldErrors.email_contact} />
            </div>
            <div>
              <label htmlFor="website" className="block text-sm font-medium text-gray-700 mb-2">
                Website
              </label>
              <input
                type="url"
                id="website"
                name="website"
                {...getFieldAriaProps(
                  fieldErrors.website,
                  'edit-org-website-error',
                  false
                )}
                value={formData.website}
                onChange={handleChange}
                onBlur={() => handleBlur('website')}
                placeholder="e.g. https://hospital.lk"
                className={`w-full px-4 py-2 border rounded-lg focus:outline-none text-gray-900 placeholder-gray-400 ${getFieldBorderClass(
                  fieldErrors.website,
                  'border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent'
                )}`}
              />
              <FieldError id="edit-org-website-error" error={fieldErrors.website} />
            </div>
          </div>

          {/* Coordinates (Latitude & Longitude) */}
          <div className="border-t border-gray-100 pt-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Map Coordinates (Optional)</h3>
            <p className="text-xs text-gray-500 mb-2">
              Leave these fields blank to automatically generate coordinates from the address. To use a precise location, copy and paste coordinates from Google Maps (e.g. 6.9271, 79.8612).
            </p>
            <details className="mt-2 mb-4 text-xs text-gray-500 cursor-pointer">
              <summary className="text-blue-600 hover:text-blue-700 font-medium focus:outline-none">
                How do I find these coordinates?
              </summary>
              <div className="mt-2 p-3 bg-gray-50 rounded-lg border border-gray-100 space-y-2 cursor-default" onClick={(e) => e.stopPropagation()}>
                <p>Coordinates represent the exact physical location of your organization on the map:</p>
                <ul className="list-disc pl-4 space-y-1">
                  <li><strong>Latitude</strong> represents the north-south position (first number).</li>
                  <li><strong>Longitude</strong> represents the east-west position (second number).</li>
                </ul>
                <p className="font-semibold mt-2">To find them using Google Maps:</p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Go to <a href="https://www.google.com/maps" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Google Maps</a>.</li>
                  <li>Find your organization&apos;s exact location on the map.</li>
                  <li><strong>Right-click</strong> (on computer) or <strong>press and hold</strong> (on mobile) on the exact spot.</li>
                  <li>A small pop-up menu will display decimal numbers at the top (e.g. <code>7.0919, 80.0064</code>).</li>
                  <li>Click/tap on those numbers to copy them. Paste the first number into Latitude and the second into Longitude.</li>
                </ol>
              </div>
            </details>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="latitude" className="block text-sm font-medium text-gray-700 mb-2">
                  Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  id="latitude"
                  name="latitude"
                  value={formData.latitude}
                  onChange={handleChange}
                  placeholder="e.g. 6.9271"
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 placeholder-gray-400"
                />
              </div>
              <div>
                <label htmlFor="longitude" className="block text-sm font-medium text-gray-700 mb-2">
                  Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  id="longitude"
                  name="longitude"
                  value={formData.longitude}
                  onChange={handleChange}
                  placeholder="e.g. 79.8612"
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 placeholder-gray-400"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-4 pt-4">
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
            <Link
              href="/organizations"
              className="px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors text-center"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
