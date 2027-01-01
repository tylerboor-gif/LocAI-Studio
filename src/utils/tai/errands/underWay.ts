// ── errands/underWay.ts (v6.9 session 7) — what he says while she is doing something with a booking ──
// She is opening a site, typing a detail he gave, or carrying out his yes, which takes seconds, and he goes on talking: in the same message grown longer, or in another. errand.ts `joined`
// asks here what those words are to what she is doing. Two reviews found both mistakes: "Never mind." after his yes was passed over and the button pressed, and "I'll drop the car off at 6"
// ended a booking. So there are two rules, by what is at stake:
//   · his yes is being carried out (`pressing`): any no, wait, stop or don't among his words holds her back. Opening the site once more costs little, a press he took back does not.
//   · anything else: only a clause that says nothing but that ("Stop, cancel that", "No, wait"), since nothing can be pressed before she has read it to him.
// His words, never hers; what they mean beyond this is Apple's to read (errand.ts). Pure.
import { namesDay } from './days';
import { siteNamed } from './sites';

const ASIDE = "oh|uh+|um+|er+|well|so|ok(?:ay)?|hey|please|actually|sorry|just|yes|yeah|yep|boss|tia|tai|now|then|for now|right now|(?:a|one|just a) (?:sec|second|minute|moment)|i mean|thanks|thank you";
const HOLD = "no|nope|nah|wait|hold (?:on|off|up|it|that)|hang on|not (?:yet|now|so fast)|pause|don't|do not|stop";
const OFF = "cancel|stop|forget|never ?mind|scrap|drop|call (?:it|that|this) off|call off|(?:don't|do not) (?:book|reserve|press|do)|i(?:'ve| have)? changed my mind";
const THE_BOOKING = "it|that|this|them|everything|all|of|about|the|my|booking|reservation|parking|errand|trip|order|site|one|button|there|here";
const A_HOLD = new RegExp(`^(?:(?:${ASIDE}) )*(?:${HOLD})(?: (?:${ASIDE}|${HOLD}))*$`, 'i'), AN_OFF = new RegExp(`^(?:(?:${ASIDE}|${HOLD}) )*(?:${OFF})(?: (?:${THE_BOOKING}|${ASIDE}))*$`, 'i');
const even = (t: string) => t.replace(/’/g, "'");
const clauses = (t: string): string[] => even(t).split(/[.!?;,:—–]+|\b(?:and|but)\b/i).map(c => c.replace(/\s+/g, ' ').trim()).filter(Boolean);
/** Phrases with such a word in them that hold nothing back. */
const HARMLESS = /\b(?:no|not a) (?:need|rush|problems?|worries|hurry|doubt|changes?|preference|trailer|big deal)\b|\b(?:i'll|i will|i can|can't|cannot|don't) (?:just )?wait\b|\b(?:don't|do not) (?:you )?(?:forget|worry|mind|rush|hurry)\b|\bnever (?:forget|worry)\b|\bdrop(?:s|ping)?[\s-]?(?:it |me |the car |my car |her |him |them )?off\b/gi;
const ANY = /\b(?:no|nope|nah|wait|hold (?:on|off|up|it|that)|hang on|not (?:yet|now|so fast|that)|don't|do not|stop|cancel|forget|never ?mind|scrap|drop|pause|wrong|changed my mind|call (?:it|that|this) off)\b/i;
/** Does he take back what she is doing? */
export const takesBack = (text: string, pressing: boolean): boolean => (pressing ? ANY.test(even(text).replace(HARMLESS, ' ')) : clauses(text).some(c => A_HOLD.test(c) || AN_OFF.test(c)));

const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const ONLY_A_DAY = new RegExp(`^(?:(?:${ASIDE}|no|make it|make that|on|the|to|through|until|till|from|and|instead|rather|this|next|${MONTH}|\\d{1,2}(?:st|nd|rd|th)?|20\\d\\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tomorrow|tonight)[\\s,.!]*)+$`, 'i');
const OF_A_TRIP = /\b(?:leav\w*|depart\w*|return\w*|com(?:e|ing) (?:back|home)|(?:get(?:ting)?|fly(?:ing)?|be) back|back (?:on|by)|instead|rather|make (?:it|that)|chang\w+|mov\w+ (?:it|that)|extend\w*)\b/i;
const OF_ELSE = /\b(?:remind\w*|calendar|timer|alarm|appointment|meeting|call|text|email|weather|play)\b|\b(?:he|she|they|who)\b|\b(?:my|our|his|her|their) (?!trip|flight|return|departure|booking|parking|dates?|days?|plans?|stay|car|plate)\w+/i;
/** The sentences of his that speak of this trip's days: not "Remind me tomorrow to pack", "My wife gets back Friday" or "It's Friday!". */
export const ofTheTrip = (text: string): string => (even(text).match(/[^.!?]+[.!?]*/g) ?? []).filter(s => ONLY_A_DAY.test(s.trim()) || (OF_A_TRIP.test(s) && !OF_ELSE.test(s))).join(' ');
/** Does another message of his speak of what she is doing: its days, its site, or a bare go-ahead (`plain`) or no? A question does not. */
export const speaksOfIt = (text: string, plain: boolean): boolean => !/\?\s*$/.test(text) && ((text.length <= 80 && (plain || clauses(text).every(c => A_HOLD.test(c) || AN_OFF.test(c)))) || !!siteNamed(text) || namesDay(ofTheTrip(text)));
