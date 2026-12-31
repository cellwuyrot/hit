import * as XLSX from "xlsx";
import * as cpexcel from "xlsx/dist/cpexcel.full";

// ESM-сборка SheetJS требует явного подключения старых кодировок.
// Без этого Windows-1251 и ранние XLS теряют кириллицу в production-сборке.
XLSX.set_cptable(cpexcel);

export { XLSX };
