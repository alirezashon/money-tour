export function workspaceUrl(fa = false, plan = 'free') {
  const url = new URL(process.env.MONEY_TOUR_TRIAL_URL || 'https://money-tour.site.arianet.app/');
  url.searchParams.set('lang', fa ? 'fa' : 'en');
  url.searchParams.set('plan', plan);
  return url.href;
}
