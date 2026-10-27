<?php
return [
    'routes' => [
        ['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
        ['name' => 'page#api_items', 'url' => '/api/items', 'verb' => 'GET'],
        ['name' => 'page#api_create', 'url' => '/api/items', 'verb' => 'POST'],
        ['name' => 'page#api_delete', 'url' => '/api/items/{id}', 'verb' => 'DELETE'],
        ['name' => 'page#image', 'url' => '/image/{filename}', 'verb' => 'GET'],
    ],
];
