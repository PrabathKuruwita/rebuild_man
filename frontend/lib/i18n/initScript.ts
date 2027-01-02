/**
 * Runs before the page is drawn. For a visitor who chose Sinhala or Tamil it
 * hides the page until that language is loaded, so English does not flash
 * first. The timer shows the page anyway when loading takes too long.
 */
export function getLanguageInitScript(): string {
  return `(function(){try{var l=localStorage.getItem("needmap-language");if(l==="si"||l==="ta"){var d=document.documentElement;d.lang=l;d.setAttribute("data-lang-loading","");setTimeout(function(){d.removeAttribute("data-lang-loading")},2500)}}catch(e){}})();`;
}
