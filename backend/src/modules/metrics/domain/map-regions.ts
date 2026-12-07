/**
 * Regions the maps can zoom into: continents for the world map (ISO alpha-2 codes)
 * and the US Census Bureau regions for the states map (postal codes).
 */

const WORLD: Record<string, string> = {
  Europa: 'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK',
  Ásia: 'AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  África: 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  'América do Norte e Central': 'AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI',
  'América do Sul': 'AR BO BR CL CO EC FK GF GY PE PY SR UY VE',
  Oceania: 'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV VU WF WS',
};

const US: Record<string, string> = {
  Nordeste: 'CT ME MA NH RI VT NJ NY PA',
  'Centro-Oeste': 'IL IN MI OH WI IA KS MN MO NE ND SD',
  Sul: 'DE DC FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX',
  Oeste: 'AZ CO ID MT NV NM UT WY AK CA HI OR WA',
};

function invert(groups: Record<string, string>): Map<string, string> {
  return new Map(Object.entries(groups).flatMap(([group, codes]) => codes.split(' ').map((code) => [code, group] as const)));
}

const BY_COUNTRY = invert(WORLD);
const BY_STATE = invert(US);

export const continentOf = (iso2: string): string | undefined => BY_COUNTRY.get(iso2);
export const censusRegionOf = (code: string): string | undefined => BY_STATE.get(code);
