<?php

namespace Tests\Feature;

use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use RuntimeException;
use Tests\TestCase;

class TrustedProxiesTest extends TestCase
{
    private const TRUSTED_PROXY = '172.28.50.10';

    private const UNTRUSTED_PEER = '203.0.113.7';

    protected function setUp(): void
    {
        $this->setProxyEnvironment(self::TRUSTED_PROXY);

        parent::setUp();

        Route::get('/__proxy-check', fn (Request $request) => response()->json([
            'secure' => $request->isSecure(),
        ]));
    }

    protected function tearDown(): void
    {
        parent::tearDown();

        $this->setProxyEnvironment(null);
        TrustProxies::at([]);
        TrustProxies::withHeaders(0);
    }

    private function setProxyEnvironment(?string $value): void
    {
        if ($value === null) {
            putenv('TRUSTED_PROXIES');
            unset($_ENV['TRUSTED_PROXIES'], $_SERVER['TRUSTED_PROXIES']);

            return;
        }

        putenv('TRUSTED_PROXIES='.$value);
        $_ENV['TRUSTED_PROXIES'] = $value;
        $_SERVER['TRUSTED_PROXIES'] = $value;
    }

    public function test_forwarded_https_is_honored_only_from_the_trusted_proxy(): void
    {
        $this->withServerVariables(['REMOTE_ADDR' => self::TRUSTED_PROXY])
            ->withHeaders(['X-Forwarded-Proto' => 'https'])
            ->getJson('/__proxy-check')
            ->assertOk()
            ->assertJsonPath('secure', true);
    }

    public function test_forwarded_https_from_an_untrusted_peer_is_ignored(): void
    {
        $this->withServerVariables(['REMOTE_ADDR' => self::UNTRUSTED_PEER])
            ->withHeaders(['X-Forwarded-Proto' => 'https'])
            ->getJson('/__proxy-check')
            ->assertOk()
            ->assertJsonPath('secure', false);
    }

    public function test_plain_http_through_the_trusted_proxy_stays_insecure(): void
    {
        $this->withServerVariables(['REMOTE_ADDR' => self::TRUSTED_PROXY])
            ->withHeaders(['X-Forwarded-Proto' => 'http'])
            ->getJson('/__proxy-check')
            ->assertOk()
            ->assertJsonPath('secure', false);
    }

    public function test_wildcard_trusted_proxies_are_rejected(): void
    {
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('TRUSTED_PROXIES tidak boleh memakai wildcard');

        $this->setProxyEnvironment('*');
        $this->refreshApplication();
    }
}