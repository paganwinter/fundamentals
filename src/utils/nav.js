function navArrToMap(navsSorted) {
  // fastest implementation
  const count = navsSorted.length;
  // fastest implementation
  const navsMap = {};
  for (let i = 0; i < count; i++) {
    const curr = navsSorted[i];
    navsMap[curr.date] = curr.nav;
  }
  return navsMap;
}

const indexNavCache = {};
async function getIndexNavs(index) {
  // return getIndexNavsCached(index);

  if (indexNavCache[index]) {
    return indexNavCache[index];
  }
  const res = await fetch(`https://paganwinter.github.io/mf-data/data/indices/${index}.json`).then(res => res.json());
  // .catch(err => {
  //   console.error(`Error fetching NAV for ${fund.schemeName} (${fund.isin}):`, err);
  //   return { isin: fund.isin, navs: [] };
  // });
  // console.log(res);
  // const navs = Object.keys(res.tris)
  //   .sort((a, b) => new Date(a) - new Date(b))
  //   .reduce((acc, date) => {
  //     acc[date] = res.tris[date].tri;
  //     return acc;
  //   }, {});

  const navsSorted = Object.entries(res.tris)
    .map(([date, item]) => ({ date, nav: item.tri }))
    .filter(item => item.nav !== null)
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const navsMap = navArrToMap(navsSorted);
  const count = navsSorted.length;
  indexNavCache[index] = {
    navs: navsMap,
    latestNav: navsSorted[count - 1].nav,
    latestNavDate: navsSorted[count - 1].date,
    // navUpdateDate: new Date().toISOString().split('T')[0],
    navUpdateDate: new Date(),
  };
  return indexNavCache[index];
}

const fundNavCache = {};
// console.log({fundNavCache});
async function getFundNavs(fund) {
  if (fundNavCache[fund.schemeCode]) {
    // if (fundNavCache[fund.schemeCode].navUpdateDate.toISOString().split('T')[0] === new Date().toISOString().split('T')[0]) {
    if ((new Date() - fundNavCache[fund.schemeCode].navUpdateDate) < 3 * 60 * 60 * 1000) { // cache for 3 hours
      return fundNavCache[fund.schemeCode];
    }
  }

  const navSource = new URL(window.location).searchParams.get('navSource') || 'mf-data';

  let navsSorted;
  if (navSource === 'mfapi') {
    const res = await fetch(`https://api.mfapi.in/mf/${fund.schemeCode}`).then(res => res.json());
    // .catch(err => {
    //   console.error(`Error fetching NAV for ${fund.schemeName} (${fund.isin}):`, err);
    //   return { isin: fund.isin, navs: [] };
    // });
    navsSorted = res.data
      .map(({ date, nav }) => ({ date: date.split('-').reverse().join('-'), nav: parseFloat(nav) }))
      .filter(item => item.nav !== null)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  } else {
    const res = await fetch(`https://paganwinter.github.io/mf-data/data/navs/${fund.schemeCode}.json`).then(res => res.json());
    // .catch(err => {
    //   console.error(`Error fetching NAV for ${fund.schemeName} (${fund.isin}):`, err);
    //   return { isin: fund.isin, navs: [] };
    // });
    navsSorted = Object.entries(res.navs)
      .map(([date, nav]) => ({ date, nav }))
      .filter(item => item.nav !== null)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }

  const navsMap = navArrToMap(navsSorted);
  const count = navsSorted.length;
  fundNavCache[fund.schemeCode] = {
    navs: navsMap,
    latestNav: navsSorted[count - 1].nav,
    latestNavDate: navsSorted[count - 1].date,
    // navUpdateDate: new Date().toISOString().split('T')[0],
    navUpdateDate: new Date(),
  };
  // console.log(fundNavCache[fund.schemeCode]);
  return fundNavCache[fund.schemeCode];
}


async function getIndexNavsCached(index) {
  const navCache = await db.loadData('index-nav-cache') ?? {};
  if (navCache?.[index] && (new Date() - new Date(navCache[index].updatedAt)) < 6 * 60 * 60 * 1000) { // cache for 6 hours
    return navCache[index];
  } else {
    const navRes = await fetch(`https://paganwinter.github.io/mf-data/data/indices/${index}.json`);
    // .catch(err => {
    //   console.error(`Error fetching NAV for index ${index}:`, err);
    //   return { navs: [] };
    // });
    if (navRes.status < 400) {
      let navs = (await navRes.json()).tris;
      navs = Object.keys(navs).sort((a, b) => new Date(b) - new Date(a)).reduce((acc, date) => { return { ...acc, [date]: navs[date].tri }; }, {});

      navCache[index] = {
        navs,
        latestNav: Object.values(navs)[0],
        latestNavDate: Object.keys(navs)[0],
        updatedAt: new Date().toISOString(),
      };
      db.saveData('index-nav-cache', navCache);
      return navCache[index];
    }
  }
}
async function getFundNavsCached(fund) {
  const navCache = await db.loadData('nav-cache') ?? {};
  if (navCache?.[fund.schemeCode] && (new Date() - new Date(navCache[fund.schemeCode].updatedAt)) < 6 * 60 * 60 * 1000) { // cache for 6 hours
    return navCache[fund.schemeCode];
  } else {
    const navRes = await fetch(`https://paganwinter.github.io/mf-data/data/navs/${fund.schemeCode}.json`);
    // .catch(err => {
    //   console.error(`Error fetching NAV for ${fund.schemeName} (${fund.isin}):`, err);
    //   return { isin: fund.isin, navs: [] };
    // });
    if (navRes.status < 400) {
      let navs = (await navRes.json()).navs;
      navs = Object.keys(navs).sort((a, b) => new Date(b) - new Date(a)).reduce((acc, date) => { return { ...acc, [date]: navs[date] }; }, {});

      navCache[fund.schemeCode] = {
        navs,
        latestNav: Object.values(navs)[0],
        latestNavDate: Object.keys(navs)[0],
        updatedAt: new Date().toISOString(),
      };
      db.saveData('nav-cache', navCache);
      return navCache[fund.schemeCode];
    }
  }
}



export {
  getIndexNavs,
  getFundNavs,
};
