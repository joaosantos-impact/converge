/** Asset lists shared by ingestion and metrics. */

/** Coins with a free Coin Metrics daily price (checked against the community catalog, 2026-12). */
export const CM_PRICE_ASSETS = [
  'btc', 'eth', 'xrp', 'bnb', 'sol', 'doge', 'ada', 'trx', 'link', 'avax', 'xlm', 'sui', 'hbar', 'bch',
  'dot', 'ltc', 'shib', 'uni', 'near', 'apt', 'icp', 'etc', 'pol', 'matic', 'atom', 'fil', 'arb', 'op',
  'inj', 'aave', 'mkr', 'algo', 'xmr', 'render', 'ondo', 'pepe', 'hype', 'ena', 'sei', 'wld', 'jup', 'tia',
  'stx', 'imx', 'grt', 'ldo', 'kas', 'vet', 'qnt', 'sand', 'mana', 'axs', 'ftm', 'crv', 'snx', 'comp',
  'cro', 'okb', 'leo', 'usdt', 'usdc', 'dai',
];

/** Assets with a free Coin Metrics market cap (all 135 in the community catalog, 2026-12). */
export const CM_MCAP_ASSETS = (
  '1inch aave ada ae_eth aion_eth algo alpha ant avaxc avaxp avaxx bal bat bch bnb bnb_eth bsv btc btg btm_eth ' +
  'buidl_eth busd comp cro crv crvusd_eth cvc dai dash dcr dgb doge dot drgn elf eos_eth etc eth eurc_eth ' +
  'fdusd_eth flow flow_native frax_eth ftt fun gas gno gnt grin gusd hbtc hedg ht husd icp icx_eth knc ldo lend ' +
  'leo_eos leo_eth link lpt lrc_eth ltc lusd_eth maid mana matic_eth mkr nas_eth neo nxm omg pax paxg pay perp ' +
  'pol_eth poly powr ppt pyusd_eth qash qnt qtum_eth ren renbtc rep rev_eth sai sdai_eth shib_eth snt snx srm ' +
  'susde_eth sushi swrv trx_eth tusd tusd_eth tusd_trx uma uni usdc usdc_avaxc usdc_eth usdc_trx usdd_eth ' +
  'usde_eth usdk usdm_eth usdt usdt_avaxc usdt_eth usdt_omni usdt_trx vet_eth vtc wbtc weth wnxm wtc xaut xem ' +
  'xlm xmr xrp xtz xvg yfi zec zil_eth zrx'
).split(' ');
