// hint は、開いたページで店舗の在庫を見る方法
export const STORES = [
  {
    id: "maruzen-junkudo",
    label: "丸善ジュンク堂",
    hint: "地域を選んで〇△✕を見る",
    url: (isbn13) => `https://www.maruzenjunkudo.co.jp/pages/shoplist?product=${isbn13}`,
  },
  {
    id: "kinokuniya",
    label: "紀伊國屋",
    hint: "「店の在庫を確認」を押す",
    url: (isbn13) => `https://www.kinokuniya.co.jp/f/dsg-01-${isbn13}`,
  },
  {
    id: "miraiya",
    label: "未来屋",
    hint: "都道府県を選ぶ",
    url: (isbn13) => `https://search.miraiyashoten.co.jp/neighborhood/${isbn13}/`,
  },
  {
    id: "yurindo",
    label: "有隣堂",
    hint: "店ごとの一覧が出る",
    url: (isbn13) => `https://search.yurindo.bscentral.jp/item?ic=${isbn13}`,
  },
  {
    id: "sanseido",
    label: "三省堂",
    hint: "店ごとの一覧が出る",
    // isbn は13桁で渡す。ハイフンなしの10桁だと先方のページがエラーになる
    url: (isbn13) => `https://www.books-sanseido.jp/booksearch/BookStockList.action?shopCode=&areaCode=&shoshiKubun=1&isbn=${isbn13}`,
  },
  {
    id: "kumazawa",
    label: "くまざわ",
    hint: "書名を押す",
    url: (isbn13) => `https://www.search.kumabook.com/kumazawa/html/products/list?name=${isbn13}`,
  },
];
