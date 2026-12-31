import { saveFeed } from "./save-product-feed";

saveFeed("yandex").catch(error => { console.error(error.message); process.exitCode = 1; });
