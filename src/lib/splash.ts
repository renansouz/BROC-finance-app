// Abertura do app. O script roda no <head>, antes da primeira pintura, e marca o <html>
// com data-splash só uma vez por sessão do navegador (ou do app instalado) e nunca para
// quem pediu menos movimento. O atributo sai depois da animação, para a abertura não
// voltar quando a pessoa navega até o início. Qualquer falha (armazenamento bloqueado)
// significa não mostrar.
export const SPLASH_INIT_SCRIPT = `try{var d=document.documentElement;if(!sessionStorage.getItem("broc.splash")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){d.setAttribute("data-splash","");sessionStorage.setItem("broc.splash","1");setTimeout(function(){d.removeAttribute("data-splash")},1200)}}catch(_){}`;
