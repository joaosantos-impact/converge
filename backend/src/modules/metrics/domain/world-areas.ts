/**
 * Countries for the world maps: ISO 3166 alpha-3 (IMF ids), alpha-2 (BIS ids),
 * numeric (world-atlas map ids) and the Portuguese name.
 */
import * as countries from 'i18n-iso-countries';
import pt from 'i18n-iso-countries/langs/pt.json';

countries.registerLocale(pt as countries.LocaleData);

export interface Country {
  iso3: string;
  iso2: string;
  numeric: string;
  name: string;
}

export const COUNTRIES: Country[] = Object.entries(countries.getAlpha3Codes()).map(([iso3, iso2]) => ({
  iso3,
  iso2,
  numeric: countries.alpha3ToNumeric(iso3) ?? '',
  name: countries.getName(iso3, 'pt') ?? iso3,
}));

/** Euro area members in 2026 (Bulgaria joined on 1 January 2026): their policy rate is the ECB's. */
export const EURO_AREA = new Set('AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' '));
