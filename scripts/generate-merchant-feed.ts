import { saveFeed } from "./save-product-feed";

saveFeed("merchant").catch(error => { console.error(error.message); process.exitCode = 1; });
