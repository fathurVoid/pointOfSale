<?php

namespace Tests\Unit;

use App\Support\ActivityAction;
use App\Support\ActivityMetadata;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;
use stdClass;

class ActivityMetadataTest extends TestCase
{
    public function test_every_supported_action_accepts_its_legitimate_metadata(): void
    {
        $validByAction = [
            ActivityAction::CASHIER_CREATED => [
                'email' => 'cashier@example.test',
                'role' => 'cashier',
                'is_active' => true,
            ],
            ActivityAction::CASHIER_DEACTIVATED => [
                'is_active' => ['before' => true, 'after' => false],
                'sessions_revoked' => true,
            ],
            ActivityAction::CASHIER_REACTIVATED => [
                'is_active' => ['before' => false, 'after' => true],
            ],
            ActivityAction::CASHIER_PASSWORD_RESET => [
                'sessions_revoked' => false,
            ],
            ActivityAction::OWNER_PROVISIONED => [
                'email' => 'owner@example.test',
                'role' => 'owner',
                'is_active' => true,
                'source' => 'console',
            ],
            ActivityAction::AUTH_LOGIN => [
                'guard' => 'web',
            ],
            ActivityAction::AUTH_LOGOUT => [],
        ];

        $this->assertSame(ActivityAction::values(), array_keys($validByAction));

        foreach ($validByAction as $action => $metadata) {
            $this->assertSame(
                $metadata,
                ActivityMetadata::validate($action, $metadata),
                "Action [{$action}] should accept its legitimate metadata.",
            );
        }
    }

    public function test_unknown_metadata_keys_are_rejected_for_every_action(): void
    {
        $validByAction = $this->validMetadata();

        foreach ($validByAction as $action => $metadata) {
            $metadata['unexpected'] = 'value';

            $this->assertValidationRejects(
                $action,
                $metadata,
                'not permitted',
                "Action [{$action}] should reject unknown metadata keys.",
            );
        }
    }

    public function test_keys_permitted_for_one_action_are_rejected_for_another(): void
    {
        $this->assertValidationRejects(
            ActivityAction::AUTH_LOGIN,
            ['email' => 'cashier@example.test'],
            'metadata.email',
        );

        $this->assertValidationRejects(
            ActivityAction::CASHIER_PASSWORD_RESET,
            ['guard' => 'web'],
            'metadata.guard',
        );

        $this->assertValidationRejects(
            ActivityAction::OWNER_PROVISIONED,
            [
                'email' => 'owner@example.test',
                'role' => 'owner',
                'is_active' => true,
                'source' => 'console',
                'sessions_revoked' => true,
            ],
            'metadata.sessions_revoked',
        );

        $this->assertValidationRejects(
            ActivityAction::CASHIER_REACTIVATED,
            [
                'is_active' => ['before' => false, 'after' => true],
                'sessions_revoked' => true,
            ],
            'metadata.sessions_revoked',
        );
    }

    public function test_sensitive_key_variants_are_rejected_as_forbidden(): void
    {
        $sensitiveKeys = [
            'password',
            'password_confirmation',
            'passwordConfirmation',
            'remember_token',
            'rememberToken',
            'session_id',
            'sessionId',
            'access_token',
            'accessToken',
            'personal_access_token',
            'personalAccessToken',
            'ip_address',
            'ipAddress',
            'user_agent',
            'userAgent',
        ];

        foreach ($sensitiveKeys as $key) {
            $this->assertValidationRejects(
                ActivityAction::AUTH_LOGIN,
                [$key => 'sensitive-value'],
                'forbidden',
                "Sensitive key [{$key}] should be forbidden.",
            );
        }

        $this->assertValidationRejects(
            ActivityAction::CASHIER_DEACTIVATED,
            [
                'is_active' => [
                    'before' => true,
                    'after' => false,
                    'rememberToken' => 'sensitive-value',
                ],
                'sessions_revoked' => true,
            ],
            'forbidden',
            'Sensitive camelCase nested keys should be forbidden.',
        );
    }

    public function test_unexpected_nested_arrays_and_objects_are_rejected(): void
    {
        $this->assertValidationRejects(
            ActivityAction::CASHIER_REACTIVATED,
            [
                'is_active' => [
                    'before' => false,
                    'after' => true,
                    'extra' => true,
                ],
            ],
            'metadata.is_active.extra',
        );

        $this->assertValidationRejects(
            ActivityAction::CASHIER_DEACTIVATED,
            [
                'is_active' => ['before' => true],
                'sessions_revoked' => true,
            ],
            'metadata.is_active.after',
        );

        $this->assertValidationRejects(
            ActivityAction::CASHIER_PASSWORD_RESET,
            ['sessions_revoked' => ['value' => true]],
            'must be a boolean',
        );

        $this->assertValidationRejects(
            ActivityAction::CASHIER_CREATED,
            [
                'email' => ['value' => 'cashier@example.test'],
                'role' => 'cashier',
                'is_active' => true,
            ],
            'must be a string',
        );

        $this->assertValidationRejects(
            ActivityAction::CASHIER_CREATED,
            [
                'email' => new stdClass,
                'role' => 'cashier',
                'is_active' => true,
            ],
            'scalar or array',
        );
    }

    public function test_invalid_types_and_null_values_are_rejected(): void
    {
        $invalidCases = [
            [
                ActivityAction::CASHIER_CREATED,
                ['email' => 123, 'role' => 'cashier', 'is_active' => true],
                'must be a string',
            ],
            [
                ActivityAction::CASHIER_CREATED,
                ['email' => 'cashier@example.test', 'role' => 'cashier', 'is_active' => 1],
                'must be a boolean',
            ],
            [
                ActivityAction::CASHIER_DEACTIVATED,
                ['is_active' => 'inactive', 'sessions_revoked' => true],
                'must be an array',
            ],
            [
                ActivityAction::CASHIER_DEACTIVATED,
                [
                    'is_active' => ['before' => 'true', 'after' => false],
                    'sessions_revoked' => true,
                ],
                'must be a boolean',
            ],
            [
                ActivityAction::CASHIER_PASSWORD_RESET,
                ['sessions_revoked' => 0],
                'must be a boolean',
            ],
            [
                ActivityAction::OWNER_PROVISIONED,
                [
                    'email' => 'owner@example.test',
                    'role' => 'owner',
                    'is_active' => null,
                    'source' => 'console',
                ],
                'may not be null',
            ],
            [
                ActivityAction::AUTH_LOGIN,
                ['guard' => true],
                'must be a string',
            ],
        ];

        foreach ($invalidCases as [$action, $metadata, $expectedMessagePart]) {
            $this->assertValidationRejects($action, $metadata, $expectedMessagePart);
        }
    }

    public function test_invalid_enum_values_are_rejected(): void
    {
        $this->assertValidationRejects(
            ActivityAction::CASHIER_CREATED,
            [
                'email' => 'cashier@example.test',
                'role' => 'owner',
                'is_active' => true,
            ],
            'must be one of [cashier]',
        );

        $this->assertValidationRejects(
            ActivityAction::OWNER_PROVISIONED,
            [
                'email' => 'owner@example.test',
                'role' => 'cashier',
                'is_active' => true,
                'source' => 'console',
            ],
            'must be one of [owner]',
        );

        $this->assertValidationRejects(
            ActivityAction::OWNER_PROVISIONED,
            [
                'email' => 'owner@example.test',
                'role' => 'owner',
                'is_active' => true,
                'source' => 'api',
            ],
            'must be one of [console]',
        );

        $this->assertValidationRejects(
            ActivityAction::AUTH_LOGIN,
            ['guard' => 'api'],
            'must be one of [web]',
        );
    }

    public function test_malformed_and_excessively_long_strings_are_rejected(): void
    {
        $this->assertValidationRejects(
            ActivityAction::OWNER_PROVISIONED,
            [
                'email' => 'not-an-email',
                'role' => 'owner',
                'is_active' => true,
                'source' => 'console',
            ],
            'valid email address',
        );

        $this->assertValidationRejects(
            ActivityAction::CASHIER_CREATED,
            [
                'email' => str_repeat('a', 250).'@example.com',
                'role' => 'cashier',
                'is_active' => true,
            ],
            'may not be greater than 255 characters',
        );

        $this->assertValidationRejects(
            ActivityAction::AUTH_LOGIN,
            ['guard' => str_repeat('w', 21)],
            'may not be greater than 20 characters',
        );
    }

    public function test_laravel_rfc_valid_emails_are_accepted_for_email_metadata(): void
    {
        $acceptedEmails = [
            'user@example.com',
            'user@localhost',
            'user@example',
            'a@b',
            'user+tag@example.com',
            '"quoted"@example.com',
            'user@[127.0.0.1]',
            'user@éxample.com',
        ];

        foreach ($acceptedEmails as $email) {
            $cashierMetadata = [
                'email' => $email,
                'role' => 'cashier',
                'is_active' => true,
            ];

            $this->assertSame(
                $cashierMetadata,
                ActivityMetadata::validate(ActivityAction::CASHIER_CREATED, $cashierMetadata),
            );

            $ownerMetadata = [
                'email' => $email,
                'role' => 'owner',
                'is_active' => true,
                'source' => 'console',
            ];

            $this->assertSame(
                $ownerMetadata,
                ActivityMetadata::validate(ActivityAction::OWNER_PROVISIONED, $ownerMetadata),
            );
        }
    }

    public function test_rfc_invalid_malformed_and_oversized_emails_are_rejected_for_email_metadata(): void
    {
        $rejectedEmails = [
            'not-an-email',
            'user@',
            '@example.com',
            'user@@example.com',
            'user@exa_mple.com',
            'user@example..com',
            "user@example.com\r\nBcc: evil@example.com",
            str_repeat('a', 64).'@'.str_repeat('b', 63).'.'.str_repeat('c', 63).'.'.str_repeat('d', 62),
        ];

        foreach ($rejectedEmails as $email) {
            $this->assertValidationRejects(
                ActivityAction::CASHIER_CREATED,
                [
                    'email' => $email,
                    'role' => 'cashier',
                    'is_active' => true,
                ],
                'valid email address',
            );

            $this->assertValidationRejects(
                ActivityAction::OWNER_PROVISIONED,
                [
                    'email' => $email,
                    'role' => 'owner',
                    'is_active' => true,
                    'source' => 'console',
                ],
                'valid email address',
            );
        }
    }

    public function test_required_keys_and_no_metadata_actions_enforce_the_schema(): void
    {
        $this->assertValidationRejects(
            ActivityAction::AUTH_LOGIN,
            [],
            'metadata.guard',
        );

        $this->assertValidationRejects(
            ActivityAction::OWNER_PROVISIONED,
            [
                'email' => 'owner@example.test',
                'role' => 'owner',
                'is_active' => true,
            ],
            'metadata.source',
        );

        $this->assertValidationRejects(
            ActivityAction::AUTH_LOGOUT,
            ['guard' => 'web'],
            'not permitted',
        );

        $this->assertSame([], ActivityMetadata::validate(ActivityAction::AUTH_LOGOUT, []));
    }

    public function test_unknown_actions_are_rejected(): void
    {
        $this->assertValidationRejects('unknown.action', [], 'Unknown activity action');
    }

    public function test_output_validation_returns_null_for_invalid_or_legacy_metadata(): void
    {
        $valid = [
            'email' => 'cashier@example.test',
            'role' => 'cashier',
            'is_active' => true,
        ];

        $this->assertSame(
            $valid,
            ActivityMetadata::forOutput(ActivityAction::CASHIER_CREATED, $valid),
        );

        $this->assertNull(ActivityMetadata::forOutput(ActivityAction::AUTH_LOGOUT, []));
        $this->assertNull(ActivityMetadata::forOutput(ActivityAction::AUTH_LOGOUT, null));
        $this->assertNull(ActivityMetadata::forOutput(
            ActivityAction::CASHIER_CREATED,
            [
                'email' => 'cashier@example.test',
                'role' => 'cashier',
                'is_active' => true,
                'debug' => 'legacy-debug-value',
            ],
        ));
        $this->assertNull(ActivityMetadata::forOutput(
            ActivityAction::AUTH_LOGIN,
            ['guard' => 'web', 'password' => 'legacy-secret'],
        ));
        $this->assertNull(ActivityMetadata::forOutput(
            ActivityAction::CASHIER_DEACTIVATED,
            ['is_active' => ['before' => true, 'after' => false]],
        ));
        $this->assertNull(ActivityMetadata::forOutput(
            ActivityAction::CASHIER_CREATED,
            'not-an-array',
        ));
        $this->assertNull(ActivityMetadata::forOutput(
            'legacy.action',
            ['guard' => 'web'],
        ));
    }

    /**
     * @return array<string, array<string, mixed>>
     */
    private function validMetadata(): array
    {
        return [
            ActivityAction::CASHIER_CREATED => [
                'email' => 'cashier@example.test',
                'role' => 'cashier',
                'is_active' => true,
            ],
            ActivityAction::CASHIER_DEACTIVATED => [
                'is_active' => ['before' => true, 'after' => false],
                'sessions_revoked' => true,
            ],
            ActivityAction::CASHIER_REACTIVATED => [
                'is_active' => ['before' => false, 'after' => true],
            ],
            ActivityAction::CASHIER_PASSWORD_RESET => [
                'sessions_revoked' => true,
            ],
            ActivityAction::OWNER_PROVISIONED => [
                'email' => 'owner@example.test',
                'role' => 'owner',
                'is_active' => true,
                'source' => 'console',
            ],
            ActivityAction::AUTH_LOGIN => [
                'guard' => 'web',
            ],
            ActivityAction::AUTH_LOGOUT => [],
        ];
    }

    /**
     * @param  array<string, mixed>  $metadata
     */
    private function assertValidationRejects(
        string $action,
        array $metadata,
        string $expectedMessagePart,
        string $message = '',
    ): void {
        try {
            ActivityMetadata::validate($action, $metadata);
            $this->fail($message !== '' ? $message : 'Metadata should have been rejected.');
        } catch (InvalidArgumentException $exception) {
            $this->assertStringContainsString($expectedMessagePart, $exception->getMessage());
        }
    }
}
