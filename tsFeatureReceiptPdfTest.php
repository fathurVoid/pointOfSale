warning: in the working copy of 'backend/app/Http/Controllers/Api/ReceiptController.php', CRLF will be replaced by LF the next time Git touches it
warning: in the working copy of 'backend/resources/views/receipts/pdf.blade.php', CRLF will be replaced by LF the next time Git touches it
warning: in the working copy of 'docker/php/entrypoint.sh', LF will be replaced by CRLF the next time Git touches it
 .../app/Http/Controllers/Api/ReceiptController.php | 109 [32m+++++[m[31m-[m
 backend/composer.json                              |   1 [32m+[m
 backend/composer.lock                              | 386 [32m++++++++++++++++++++[m[31m-[m
 backend/resources/views/receipts/pdf.blade.php     | 208 [32m++++[m[31m-------[m
 backend/routes/api.php                             |   5 [32m+[m
 frontend/src/App.jsx                               | 270 [32m+++++++[m[31m-------[m
 frontend/src/components/receipts/ReceiptModal.jsx  | 151 [32m++++[m[31m----[m
 .../src/components/receipts/ThermalReceipt.jsx     | 227 [32m+++++++[m[31m-----[m
 frontend/src/pages/CashierPosPage.jsx              | 265 [32m++++++++[m[31m------[m
 frontend/src/pages/TransactionHistoryPage.jsx      | 110 [32m++++[m[31m--[m
 10 files changed, 1166 insertions(+), 566 deletions(-)
