<?php
namespace OCA\Gallery\Controller;

use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;
use OCP\Util;

class PageController extends Controller {
    public function __construct(string $appName, IRequest $request) {
        parent::__construct($appName, $request);
    }

    /**
     * @NoCSRFRequired
     * @NoAdminRequired
     */
    public function index(): TemplateResponse {
        Util::addStyle($this->appName, 'style');
        Util::addScript($this->appName, 'main');
        return new TemplateResponse($this->appName, 'index');
    }

    /**
     * @NoCSRFRequired
     * @NoAdminRequired
     */
    public function apiItems(): JSONResponse {
        $ch = curl_init('http://backend:4000/api/gallery?all=true');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 6);
        $res = curl_exec($ch);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) {
            return new JSONResponse(['success' => false, 'error' => $err], 500);
        }

        $json = json_decode($res, true);
        return new JSONResponse($json ?: ['success' => false, 'error' => 'Invalid JSON']);
    }

    /**
     * @NoCSRFRequired
     * @NoAdminRequired
     */
    public function apiCreate(): JSONResponse {
        $input = file_get_contents('php://input');
        
        $ch = curl_init('http://backend:4000/api/gallery');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $input);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        curl_setopt($ch, CURLOPT_TIMEOUT, 15);
        $res = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) {
            return new JSONResponse(['success' => false, 'error' => $err], 500);
        }

        $json = json_decode($res, true);
        return new JSONResponse($json ?: ['success' => false, 'error' => 'Backend response error'], $httpCode ?: 200);
    }

    /**
     * @NoCSRFRequired
     * @NoAdminRequired
     */
    public function apiDelete(int $id): JSONResponse {
        $ch = curl_init("http://backend:4000/api/gallery/{$id}");
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'DELETE');
        curl_setopt($ch, CURLOPT_TIMEOUT, 6);
        $res = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) {
            return new JSONResponse(['success' => false, 'error' => $err], 500);
        }

        $json = json_decode($res, true);
        return new JSONResponse($json ?: ['success' => false, 'error' => 'Delete failed'], $httpCode ?: 200);
    }

    /**
     * @NoCSRFRequired
     * @NoAdminRequired
     */
    public function image(string $filename) {
        $clean = basename($filename);
        $ch = curl_init("http://backend:4000/uploads/" . urlencode($clean));
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 12);
        $content = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
        curl_close($ch);

        if ($httpCode !== 200 || !$content) {
            return new \OCP\AppFramework\Http\DataResponse('Image not found', 404);
        }

        return new \OCP\AppFramework\Http\DataDisplayResponse($content, 200, [
            'Content-Type' => $contentType ?: 'image/jpeg',
            'Cache-Control' => 'public, max-age=86400',
        ]);
    }
}

