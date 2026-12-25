export const THEME_KEY = "kotonaha.theme";
export const LOCALE_KEY = "kotonaha.locale";
/** Cookie mirror of the locale so server components can pick the content language. */
export const LOCALE_COOKIE = "kotonaha_locale";
export type Theme = "kami" | "sumi";

/** Runs in <head> before first paint to apply stored theme / language without a flash. */
export const PREFERENCE_SCRIPT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem("${THEME_KEY}");if(t==="kami"||t==="sumi")d.dataset.theme=t;var l=localStorage.getItem("${LOCALE_KEY}");if(l==="zh-CN"||l==="en"){d.lang=l;if(document.cookie.indexOf("${LOCALE_COOKIE}="+l)<0)document.cookie="${LOCALE_COOKIE}="+l+"; path=/; max-age=31536000; samesite=lax";}}catch(e){}})();`;
