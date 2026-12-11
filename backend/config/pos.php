<?php

return [
    'store' => [
        'name' => env('STORE_NAME', config('app.name', 'POS Store')),
        'address' => env('STORE_ADDRESS', ''),
        'phone' => env('STORE_PHONE', ''),
    ],
];
