import {
  Funnel,
  ReceiptIndianRupee,
  ChartNoAxesCombined,
  ChartPie,
  Blocks,
  Landmark,
  ClipboardList,
  ChartColumnBig,
  ShoppingBasket,
  BanknoteArrowDown,

  ChevronsUpDown,
  ChevronsDownUp,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,

  LayoutList,
  ListCollapse,
  ChartBarStacked,
  Logs,
  ListTree,

  CalendarPlus,
  CalendarDays,
  HandCoins,
  Coins,

  Sun,
  Moon,

  X,

  // BanknoteArrowUp,
  // Calendar,
  // CalendarDays,
  // TableProperties,
  // Layers,
  // Wallet,
  // PiggyBank,
  // HandCoins,
  // Coins,
} from 'lucide-react';


// const ICONS = {
//   filter:      'M4 6h16M7 10h10M10 14h4',
//   summary:     'M4 6h16M4 12h12M4 18h8',
//   performance: 'M3 17l5-6 4 3 4-6 5-4',
//   investments:    'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
//   transactions:      'M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4',
//   holdings:      'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
//   allocation:         'M12 2v10h10A10 10 0 0012 2z',
//   category:    'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
//   funds:        'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 0V6m0 6v4m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1',
// };
// function Icon({ name, size = 18 }) {
//   const d = ICONS[name];
//   if (!d) return null;
//   return (
//     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
//       width={size} height={size} fill="none" stroke="currentColor"
//       strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
//       style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: 6, opacity: 0.65, flexShrink: 0 }}
//       aria-hidden="true"
//     >
//       <path d={d} />
//     </svg>
//   );
// }

export function Icon({ name, size = 24, style = {} }) {
  style = {
    paddingRight: 0,
    ...style,
  };
  const iconMap = {
    filter: <Funnel size={size} style={style} />,
    summary: <ReceiptIndianRupee size={size} style={style} />,
    performance: <ChartNoAxesCombined size={size} style={style} />,
    // investments: <CalendarDays size={size} style={style} />,
    investments: <ChartColumnBig size={size} style={style} />,
    transactions: <ClipboardList size={size} style={style} />,
    holdings: <ShoppingBasket size={size} style={style} />,
    redemptions: <HandCoins size={size} style={style} />,
    allocation: <ChartPie size={size} style={style} />,
    category: <Blocks size={size} style={style} />,
    funds: <Landmark size={size} style={style} />,
    arrowLeft: <ChevronLeft size={size} style={style} />,
    arrowRight: <ChevronRight size={size} style={style} />,
    arrowDown: <ChevronDown size={size} style={style} />,
    arrowUp: <ChevronUp size={size} style={style} />,
    statsList: <LayoutList size={size} style={style} />,
    sipList: <CalendarDays size={size} style={style} />,
    gains: <Coins size={size} style={style} />,
    sun: <Sun size={size} style={style} />,
    moon: <Moon size={size} style={style} />,

    arrowDownUp: <ChevronsDownUp size={size} style={style} />,
    arrowUpDown: <ChevronsUpDown size={size} style={style} />,

    

    x: <X size={size} style={style} />,
  };
  return iconMap[name];
}
