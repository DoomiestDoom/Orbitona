// Only these public identifiers reach the site. An empty slot means the
// page can offer Orbitona's own support link without contacting Google.
export function adSense({ publisherId, guideSlot, simulatorSlot = '' }) {
  if (typeof publisherId !== 'string' || !/^pub-\d{16}$/.test(publisherId)) {
    throw new Error('Expected an AdSense publisher ID in the form pub- followed by 16 digits.');
  }
  const slotTag = (slot) => {
    if (typeof slot !== 'string' || !/^\d*$/.test(slot)) {
      throw new Error('Use a numeric data-ad-slot string for each placement, or leave it empty.');
    }
    return slot ? `\n    <meta name="orbitona-ad-slot" content="${slot}" />` : '';
  };
  return {
    verification: `<meta name="google-adsense-account" content="ca-${publisherId}" />`,
    sellers: `google.com, ${publisherId}, DIRECT, f08c47fec0942fa0\n`,
    guide: slotTag(guideSlot),
    simulator: slotTag(simulatorSlot),
  };
}
