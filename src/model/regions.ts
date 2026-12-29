// Every country, with the way people there measure buildings and the room
// sizes they usually plan for. The sizes are typical planning sizes, not legal
// minimums. Building codes are not stored here: the app names the missing code
// and sends the user to the local authority for countries it has no rules for.
export type Units = "metric" | "imperial";
export type SizeProfile = "international" | "generous" | "compact";

const TABLE = "AF|Afghanistan;AL|Albania;DZ|Algeria;AS|American Samoa;AD|Andorra;AO|Angola;AI|Anguilla;AG|Antigua and Barbuda;AR|Argentina;AM|Armenia;AW|Aruba;AU|Australia;AT|Austria;AZ|Azerbaijan;BS|Bahamas;BH|Bahrain;BD|Bangladesh;BB|Barbados;BY|Belarus;BE|Belgium;BZ|Belize;BJ|Benin;BM|Bermuda;BT|Bhutan;BO|Bolivia;BQ|Bonaire, Sint Eustatius and Saba;BA|Bosnia and Herzegovina;BW|Botswana;BR|Brazil;IO|British Indian Ocean Territory;VG|British Virgin Islands;BN|Brunei;BG|Bulgaria;BF|Burkina Faso;BI|Burundi;CV|Cabo Verde;KH|Cambodia;CM|Cameroon;CA|Canada;KY|Cayman Islands;CF|Central African Republic;TD|Chad;CL|Chile;CN|China;CX|Christmas Island;CC|Cocos (Keeling) Islands;CO|Colombia;KM|Comoros;CG|Congo;CD|Congo, Democratic Republic of the;CK|Cook Islands;CR|Costa Rica;CI|Cote d'Ivoire;HR|Croatia;CU|Cuba;CW|Curacao;CY|Cyprus;CZ|Czechia;DK|Denmark;DJ|Djibouti;DM|Dominica;DO|Dominican Republic;EC|Ecuador;EG|Egypt;SV|El Salvador;GQ|Equatorial Guinea;ER|Eritrea;EE|Estonia;SZ|Eswatini;ET|Ethiopia;FK|Falkland Islands;FO|Faroe Islands;FJ|Fiji;FI|Finland;FR|France;GF|French Guiana;PF|French Polynesia;GA|Gabon;GM|Gambia;GE|Georgia;DE|Germany;GH|Ghana;GI|Gibraltar;GR|Greece;GL|Greenland;GD|Grenada;GP|Guadeloupe;GU|Guam;GT|Guatemala;GG|Guernsey;GN|Guinea;GW|Guinea-Bissau;GY|Guyana;HT|Haiti;VA|Holy See;HN|Honduras;HK|Hong Kong;HU|Hungary;IS|Iceland;IN|India;ID|Indonesia;IR|Iran;IQ|Iraq;IE|Ireland;IM|Isle of Man;IL|Israel;IT|Italy;JM|Jamaica;JP|Japan;JE|Jersey;JO|Jordan;KZ|Kazakhstan;KE|Kenya;KI|Kiribati;XK|Kosovo;KW|Kuwait;KG|Kyrgyzstan;LA|Laos;LV|Latvia;LB|Lebanon;LS|Lesotho;LR|Liberia;LY|Libya;LI|Liechtenstein;LT|Lithuania;LU|Luxembourg;MO|Macao;MG|Madagascar;MW|Malawi;MY|Malaysia;MV|Maldives;ML|Mali;MT|Malta;MH|Marshall Islands;MQ|Martinique;MR|Mauritania;MU|Mauritius;YT|Mayotte;MX|Mexico;FM|Micronesia;MD|Moldova;MC|Monaco;MN|Mongolia;ME|Montenegro;MS|Montserrat;MA|Morocco;MZ|Mozambique;MM|Myanmar;NA|Namibia;NR|Nauru;NP|Nepal;NL|Netherlands;NC|New Caledonia;NZ|New Zealand;NI|Nicaragua;NE|Niger;NG|Nigeria;NU|Niue;NF|Norfolk Island;KP|North Korea;MK|North Macedonia;MP|Northern Mariana Islands;NO|Norway;OM|Oman;PK|Pakistan;PW|Palau;PS|Palestine;PA|Panama;PG|Papua New Guinea;PY|Paraguay;PE|Peru;PH|Philippines;PN|Pitcairn Islands;PL|Poland;PT|Portugal;PR|Puerto Rico;QA|Qatar;RE|Reunion;RO|Romania;RU|Russia;RW|Rwanda;BL|Saint Barthelemy;SH|Saint Helena;KN|Saint Kitts and Nevis;LC|Saint Lucia;MF|Saint Martin;PM|Saint Pierre and Miquelon;VC|Saint Vincent and the Grenadines;WS|Samoa;SM|San Marino;ST|Sao Tome and Principe;SA|Saudi Arabia;SN|Senegal;RS|Serbia;SC|Seychelles;SL|Sierra Leone;SG|Singapore;SX|Sint Maarten;SK|Slovakia;SI|Slovenia;SB|Solomon Islands;SO|Somalia;ZA|South Africa;KR|South Korea;SS|South Sudan;ES|Spain;LK|Sri Lanka;SD|Sudan;SR|Suriname;SJ|Svalbard and Jan Mayen;SE|Sweden;CH|Switzerland;SY|Syria;TW|Taiwan;TJ|Tajikistan;TZ|Tanzania;TH|Thailand;TL|Timor-Leste;TG|Togo;TK|Tokelau;TO|Tonga;TT|Trinidad and Tobago;TN|Tunisia;TR|Turkiye;TM|Turkmenistan;TC|Turks and Caicos Islands;TV|Tuvalu;UG|Uganda;UA|Ukraine;AE|United Arab Emirates;GB|United Kingdom;US|United States;UY|Uruguay;UZ|Uzbekistan;VU|Vanuatu;VE|Venezuela;VN|Vietnam;VI|Virgin Islands (US);WF|Wallis and Futuna;EH|Western Sahara;YE|Yemen;ZM|Zambia;ZW|Zimbabwe";
export const COUNTRIES: { code: string; name: string }[] = TABLE.split(";").map((s) => { const [code, name] = s.split("|"); return { code, name }; }).sort((a, b) => a.name.localeCompare(b.name, "en"));
const NAMES = new Map(COUNTRIES.map((c) => [c.code, c.name]));
/** A place a person can choose. "other" is kept for projects saved before the full list. */
export const isCountry = (v: string) => v === "" || v === "other" || NAMES.has(v);
export const countryName = (code: string) => (code === "" ? "Not given" : code === "other" ? "Another country" : NAMES.get(code) ?? code);

/** Places where building drawings are made in feet and inches. */
const IMPERIAL = new Set(["US", "AS", "GU", "MP", "PR", "VI", "LR", "MM"]);
export const unitsFor = (country: string): Units => (IMPERIAL.has(country) ? "imperial" : "metric");

/** Larger rooms are usual where houses are big and land is cheap. Smaller rooms where space is dear. */
const GENEROUS = new Set(["US", "CA", "AU", "NZ", "AS", "GU", "MP", "PR", "VI"]);
const COMPACT = new Set(["GB", "IE", "FR", "DE", "IT", "ES", "PT", "NL", "BE", "LU", "CH", "AT", "DK", "SE", "NO", "FI", "IS", "JP", "KR", "HK", "SG", "TW", "MO", "CN", "MC", "LI", "MT", "GG", "JE", "IM"]);
export const profileFor = (country: string): SizeProfile => (GENEROUS.has(country) ? "generous" : COMPACT.has(country) ? "compact" : "international");
/** How much to scale a typical room area for a region. Only living, sleeping, kitchen and wet rooms differ. */
export const AREA_SCALE: Record<SizeProfile, Partial<Record<string, number>>> = {
  international: {},
  generous: { living: 1.2, sleeping: 1.15, kitchen: 1.2, wet: 1.15, dwelling: 1.15 },
  compact: { living: 0.85, sleeping: 0.9, kitchen: 0.85, wet: 0.9, dwelling: 0.9 },
};
export const profileNote = (p: SizeProfile) => (p === "generous" ? "Rooms are planned larger than the international default, as is usual in this country." : p === "compact" ? "Rooms are planned a little smaller than the international default, as is usual in this country." : "Rooms use the international default sizes.");

/** Places where homes are usually cooled for much of the year. Used only to draw cooling points. The note on each sheet says to confirm it. */
const HOT = new Set("GH NG BJ TG CI BF ML NE SN GM GN GW SL LR CM GA GQ CG CD CF TD SD SS ER DJ SO ET KE UG TZ RW BI MZ MG MW ZM AO SA AE QA KW BH OM YE IQ IR EG LY PK IN BD LK MV MM TH KH LA VN MY SG ID PH BN TL PG FJ JM TT BB BS CU DO HT PR GT BZ HN SV NI CR PA CO VE GY SR GF EC BR KY TC AW CW".split(" "));
export const hotClimate = (country: string) => HOT.has(country);
