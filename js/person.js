// Real people to call. Works offline because it is part of the app.
import { h, icon, sheet, link } from './ui.js';
import { saveMe } from './main.js';
export const PLACES = {
  CA: { name: 'Canada', call: '988', text: '988', line: 'Call or text 9-8-8, any time, in English or French', emergency: '911', site: 'https://988.ca',
    abuse: { label: 'Family violence help near you', site: 'https://www.canada.ca/en/public-health/services/health-promotion/stop-family-violence/services.html' },
    drugs: { label: 'Alcohol and drug help near you', site: 'https://www.canada.ca/en/health-canada/services/substance-use/get-help-with-substance-use.html' } },
  US: { name: 'United States', call: '988', text: '988', line: 'Call or text 988, any time', emergency: '911', site: 'https://988lifeline.org',
    abuse: { label: 'Domestic violence hotline', call: '1-800-799-7233' }, drugs: { label: 'Alcohol and drug helpline', call: '1-800-662-4357' } },
  IN: { name: 'India', call: '14416', line: 'Call Tele MANAS on 14416, any time', emergency: '112', site: 'https://telemanas.mohfw.gov.in',
    abuse: { label: 'Women’s helpline', call: '181' }, drugs: { label: 'Alcohol and drug helpline', call: '14446' } },
  XX: { name: 'Somewhere else', emergency: '112', site: 'https://findahelpline.com' },
};
const CANADA = /^Canada\/|America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina|St_Johns|Montreal|Moncton|Whitehorse|Yellowknife|Iqaluit|Goose_Bay|Glace_Bay|Thunder_Bay|Nipigon|Rainy_River|Atikokan|Blanc-Sablon|Cambridge_Bay|Creston|Dawson|Dawson_Creek|Fort_Nelson|Inuvik|Rankin_Inlet|Resolute|Swift_Current|Pangnirtung)$/;
const STATES = /^US\/|^Pacific\/Honolulu$|America\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Nome|Yakutat|Metlakatla|Adak|Menominee|Puerto_Rico|Indianapolis|Louisville|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)$/;
// Goes by where the phone is, not by its language. Anywhere it does not know, it says so instead of showing another country's numbers.
export function guessPlace(zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '', lang = navigator.language ?? '') {
  if (!zone) return /-CA$/.test(lang) ? 'CA' : /-IN$/.test(lang) ? 'IN' : /-US$/.test(lang) ? 'US' : 'XX';
  return /Kolkata|Calcutta/.test(zone) ? 'IN' : CANADA.test(zone) ? 'CA' : STATES.test(zone) ? 'US' : 'XX';
}
const dial = s => s.replace(/[^\d+]/g, '');
const SAY = {
  medical: 'Chest pain, fainting or trouble breathing needs a doctor now, not an app.',
  danger: 'If you or someone else is in danger now, get somewhere safe and call emergency services.',
  drugs: 'You do not have to do this alone. A doctor or a helpline can help you stop safely.',
};
// `why` is 'medical', 'danger', 'drugs' or nothing, and decides what comes first.
export function personSheet(me = {}, why) {
  sheet(why === 'medical' ? 'Get medical help' : 'Talk to a person', () => {
    const say = h('p', { role: 'status' }), box = h('div', {});
    const call = (text, number, cls = '') => h('a', { class: `btn ${cls}`, href: `tel:${dial(number)}` }, icon('person'), text);
    const extra = (x, cls = 'quiet') => x && (x.call ? call(`${x.label}: ${x.call}`, x.call, cls) : link(x.site, x.label));
    const show = code => {
      const p = PLACES[code], other = code === 'XX';
      for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.code === code));
      say.textContent = [SAY[why] ?? 'If you might hurt yourself, or you just cannot carry this alone, someone will pick up.', !why && p.line && `${p.line}.`, other && 'On most mobile phones 112 reaches emergency services. If it does not work where you are, use your local number.'].filter(Boolean).join(' ');
      const emergency = call(why === 'medical' ? `Call ${p.emergency} now` : `In danger now: call ${p.emergency}`, p.emergency, why === 'medical' ? '' : 'danger');
      const crisis = other ? h('a', { class: 'btn', href: p.site, target: '_blank', rel: 'noopener noreferrer' }, 'Find a line near you') : [call(`Call ${p.call}`, p.call, why ? 'quiet' : ''), p.text && h('a', { class: 'btn quiet', href: `sms:${p.text}` }, `Text ${p.text}`)];
      const own = me.contact?.phone && [h('a', { class: 'btn quiet', href: `tel:${dial(me.contact.phone)}` }, `Call ${me.contact.name || 'your person'}`), h('a', { class: 'btn quiet', href: `sms:${dial(me.contact.phone)}` }, `Text ${me.contact.name || 'your person'}`)];
      const list = { medical: [emergency, own], danger: [emergency, extra(p.abuse, ''), crisis, own], drugs: [extra(p.drugs, ''), emergency, crisis, own] }[why] ?? [crisis, emergency, own, p.abuse && h('p', { class: 'note' }, 'Is someone hurting or scaring you?'), extra(p.abuse)];
      box.replaceChildren(...list.flat(2).filter(Boolean));
    };
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Country' }, Object.entries(PLACES).map(([k, v]) => h('button', { 'data-code': k, onclick: () => { me.place = k; show(k); saveMe({ place: k }).catch(() => {}); } }, v.name)));
    show(PLACES[me.place] ? me.place : guessPlace());
    return [say, box, seg, why !== 'medical' && h('p', { class: 'note' }, 'Not in the list? ', link('https://findahelpline.com', 'Find a line in your country'))];
  });
}
