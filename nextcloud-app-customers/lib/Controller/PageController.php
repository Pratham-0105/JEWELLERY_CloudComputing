<?php
namespace OCA\Customers\Controller;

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
    public function apiCustomers(): JSONResponse {
        $ch = curl_init('http://backend:4000/api/users/all-customers');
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
    public function apiInvoice(int $orderId) {
        $ch = curl_init('http://backend:4000/api/orders/' . $orderId . '/invoice');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 10);
        $pdf = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($code !== 200 || !$pdf) {
            return new JSONResponse(['success' => false, 'error' => 'Invoice not found'], 404);
        }

        header('Content-Type: application/pdf');
        header('Content-Disposition: inline; filename="Invoice_Order_' . $orderId . '.pdf"');
        echo $pdf;
        exit;
    }
}
