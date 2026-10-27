<?php
return [
    'routes' => [
        ['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
        ['name' => 'page#api_customers', 'url' => '/api/customers', 'verb' => 'GET'],
        ['name' => 'page#api_invoice', 'url' => '/api/invoice/{orderId}', 'verb' => 'GET'],
    ],
];
