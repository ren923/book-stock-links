export const STORES = [
  { id: "openbd", label: "近くの書店", url: (isbn13) => `https://demo.openbs.jp/${isbn13}/` },
  { id: "maruzen-junkudo", label: "丸善ジュンク堂", url: (isbn13) => `https://www.maruzenjunkudo.co.jp/pages/shoplist?product=${isbn13}` },
  { id: "kinokuniya", label: "紀伊國屋", url: (isbn13) => `https://www.kinokuniya.co.jp/f/dsg-01-${isbn13}` },
];
