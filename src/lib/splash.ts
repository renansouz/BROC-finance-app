// Runs in <head> before the first paint. Marks <html data-splash> once per session,
// never with reduced motion. Any failure means no splash.
export const SPLASH_INIT_SCRIPT = `try{var d=document.documentElement;if(!sessionStorage.getItem("broc.splash")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){d.setAttribute("data-splash","");sessionStorage.setItem("broc.splash","1");setTimeout(function(){d.removeAttribute("data-splash")},1200)}}catch(_){}`;
