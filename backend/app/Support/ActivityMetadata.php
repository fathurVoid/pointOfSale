<?php

namespace App\Support;

use Egulias\EmailValidator\EmailValidator;
use Egulias\EmailValidator\Validation\RFCValidation;
use InvalidArgumentException;

final class ActivityMetadata
{
    /**
     * Defense-in-depth denylist for sensitive key names.
     *
     * The authoritative rule is the per-action allowlist below. Keys must match
     * an action schema, and values must satisfy that schema's constraints.
     * This list catches obvious sensitive names even if a future schema is
     * accidentally widened.
     *
     * @var array<int, string>
     */
    private const FORBIDDEN_METADATA_KEYS = [
        'password',
        'password_confirmation',
        'current_password',
        'new_password',
        'password_hash',
        'hashed_password',
        'passwd',
        'pwd',
        'remember_token',
        'password_reset_token',
        'email_verification_token',
        'token',
        'access_token',
        'refresh_token',
        'bearer_token',
        'personal_access_token',
        'sanctum_token',
        'session',
        'session_id',
        'session_token',
        'cookie',
        'cookies',
        'set_cookie',
        'authorization',
        'authorization_header',
        'auth_header',
        'csrf_token',
        'xsrf_token',
        '_token',
        'raw_request',
        'request_body',
        'raw_body',
        'secret',
        'client_secret',
        'private_key',
        'secret_key',
        'api_key',
        'ip_address',
        'user_agent',
    ];

    /**
     * @var array<string, array<string, array<string, mixed>>>
     */
    private const SCHEMAS = [
        'cashier.created' => [
            'email' => [
                'type' => 'string',
                'nullable' => false,
                'required' => true,
                'max' => 255,
                'format' => 'email',
            ],
            'role' => [
                'type' => 'string',
                'nullable' => false,
                'required' => true,
                'max' => 20,
                'enum' => ['cashier'],
            ],
            'is_active' => [
                'type' => 'boolean',
                'nullable' => false,
                'required' => true,
            ],
        ],
        'cashier.deactivated' => [
            'is_active' => [
                'type' => 'array',
                'nullable' => false,
                'required' => true,
                'schema' => [
                    'before' => [
                        'type' => 'boolean',
                        'nullable' => false,
                        'required' => true,
                    ],
                    'after' => [
                        'type' => 'boolean',
                        'nullable' => false,
                        'required' => true,
                    ],
                ],
            ],
            'sessions_revoked' => [
                'type' => 'boolean',
                'nullable' => false,
                'required' => true,
            ],
        ],
        'cashier.reactivated' => [
            'is_active' => [
                'type' => 'array',
                'nullable' => false,
                'required' => true,
                'schema' => [
                    'before' => [
                        'type' => 'boolean',
                        'nullable' => false,
                        'required' => true,
                    ],
                    'after' => [
                        'type' => 'boolean',
                        'nullable' => false,
                        'required' => true,
                    ],
                ],
            ],
        ],
        'cashier.password_reset' => [
            'sessions_revoked' => [
                'type' => 'boolean',
                'nullable' => false,
                'required' => true,
            ],
        ],
        'owner.provisioned' => [
            'email' => [
                'type' => 'string',
                'nullable' => false,
                'required' => true,
                'max' => 255,
                'format' => 'email',
            ],
            'role' => [
                'type' => 'string',
                'nullable' => false,
                'required' => true,
                'max' => 20,
                'enum' => ['owner'],
            ],
            'is_active' => [
                'type' => 'boolean',
                'nullable' => false,
                'required' => true,
            ],
            'source' => [
                'type' => 'string',
                'nullable' => false,
                'required' => true,
                'max' => 20,
                'enum' => ['console'],
            ],
        ],
        'auth.login' => [
            'guard' => [
                'type' => 'string',
                'nullable' => false,
                'required' => true,
                'max' => 20,
                'enum' => ['web'],
            ],
        ],
        'auth.logout' => [],
    ];

    /**
     * Validate metadata against the explicit schema for the given action.
     *
     * The original metadata array is returned with its key order preserved.
     * Unknown keys, forbidden keys, invalid types, invalid enums, malformed
     * strings, unexpected nested structures, and missing required keys all
     * throw InvalidArgumentException rather than being silently discarded.
     *
     * @param  array<string, mixed>  $metadata
     * @return array<string, mixed>
     */
    public static function validate(string $action, array $metadata): array
    {
        if (! in_array($action, ActivityAction::values(), true) || ! array_key_exists($action, self::SCHEMAS)) {
            throw new InvalidArgumentException("Unknown activity action [{$action}].");
        }

        self::assertNoForbiddenKeys($metadata, 'metadata');
        self::assertScalarOrArrayValues($metadata, 'metadata');

        $schema = self::SCHEMAS[$action];

        foreach (array_keys($metadata) as $key) {
            if (! is_string($key) || ! array_key_exists($key, $schema)) {
                throw new InvalidArgumentException(
                    "Activity metadata key [metadata.{$key}] is not permitted for action [{$action}]."
                );
            }
        }

        foreach ($schema as $key => $definition) {
            if (! array_key_exists($key, $metadata)) {
                if ($definition['required'] ?? true) {
                    throw new InvalidArgumentException(
                        "Activity metadata key [metadata.{$key}] is required for action [{$action}]."
                    );
                }

                continue;
            }

            self::assertValue($metadata[$key], $definition, "metadata.{$key}", $action);
        }

        return $metadata;
    }

    /**
     * Validate stored metadata before exposing it through the read API.
     *
     * Invalid, legacy, or unknown-action metadata is returned as null so raw
     * unapproved values are never exposed. Valid empty metadata retains the
     * existing null representation.
     *
     * @return array<string, mixed>|null
     */
    public static function forOutput(string $action, mixed $metadata): ?array
    {
        if ($metadata === null) {
            return null;
        }

        if (! is_array($metadata)) {
            return null;
        }

        try {
            $validated = self::validate($action, $metadata);
        } catch (InvalidArgumentException) {
            return null;
        }

        return $validated === [] ? null : $validated;
    }

    /**
     * @param  array<mixed, mixed>  $metadata
     */
    private static function assertNoForbiddenKeys(array $metadata, string $path): void
    {
        foreach ($metadata as $key => $value) {
            $keyString = (string) $key;

            if (self::isForbiddenKey($keyString)) {
                throw new InvalidArgumentException(
                    "Activity metadata key [{$path}.{$keyString}] is forbidden."
                );
            }

            if (is_array($value)) {
                self::assertNoForbiddenKeys($value, "{$path}.{$keyString}");
            }
        }
    }

    /**
     * @param  array<mixed, mixed>  $metadata
     */
    private static function assertScalarOrArrayValues(array $metadata, string $path): void
    {
        foreach ($metadata as $key => $value) {
            $keyString = (string) $key;

            if (is_object($value) || is_resource($value)) {
                throw new InvalidArgumentException(
                    "Activity metadata value [{$path}.{$keyString}] must be a scalar or array."
                );
            }

            if (is_array($value)) {
                self::assertScalarOrArrayValues($value, "{$path}.{$keyString}");
            }
        }
    }

    private static function isForbiddenKey(string $key): bool
    {
        $normalizedKey = self::normalizeKey($key);
        $compactKey = str_replace('_', '', $normalizedKey);

        foreach (self::FORBIDDEN_METADATA_KEYS as $forbiddenKey) {
            $normalizedForbidden = self::normalizeKey($forbiddenKey);

            if (
                $normalizedKey === $normalizedForbidden
                || $compactKey === str_replace('_', '', $normalizedForbidden)
            ) {
                return true;
            }
        }

        return false;
    }

    private static function normalizeKey(string $key): string
    {
        $key = str_replace(['-', ' '], '_', $key);
        $key = preg_replace('/([a-z0-9])([A-Z])/', '$1_$2', $key) ?? $key;
        $key = preg_replace('/([A-Z]+)([A-Z][a-z])/', '$1_$2', $key) ?? $key;
        $key = strtolower($key);
        $key = preg_replace('/[^a-z0-9]+/', '_', $key) ?? '';
        $key = trim($key, '_');

        return $key === '' ? strtolower((string) $key) : $key;
    }

    /**
     * @param  array<string, mixed>  $definition
     */
    private static function assertValue(mixed $value, array $definition, string $path, string $action): void
    {
        if ($value === null) {
            if (! ($definition['nullable'] ?? false)) {
                throw new InvalidArgumentException(
                    "Activity metadata value [{$path}] may not be null for action [{$action}]."
                );
            }

            return;
        }

        $type = $definition['type'] ?? null;

        if ($type === 'string') {
            if (! is_string($value)) {
                throw new InvalidArgumentException(
                    "Activity metadata value [{$path}] must be a string for action [{$action}]."
                );
            }

            if (isset($definition['max']) && mb_strlen($value) > (int) $definition['max']) {
                throw new InvalidArgumentException(
                    "Activity metadata value [{$path}] may not be greater than {$definition['max']} characters."
                );
            }

            if (isset($definition['enum']) && ! in_array($value, $definition['enum'], true)) {
                throw new InvalidArgumentException(
                    "Activity metadata value [{$path}] must be one of [".implode(', ', $definition['enum'])."]. "
                );
            }

            if (($definition['format'] ?? null) === 'email' && ! self::isValidEmail($value)) {
                throw new InvalidArgumentException(
                    "Activity metadata value [{$path}] must be a valid email address."
                );
            }

            return;
        }

        if ($type === 'boolean') {
            if (! is_bool($value)) {
                throw new InvalidArgumentException(
                    "Activity metadata value [{$path}] must be a boolean for action [{$action}]."
                );
            }

            return;
        }

        if ($type === 'array') {
            if (! is_array($value)) {
                throw new InvalidArgumentException(
                    "Activity metadata value [{$path}] must be an array for action [{$action}]."
                );
            }

            $subSchema = $definition['schema'] ?? [];

            foreach (array_keys($value) as $nestedKey) {
                if (! is_string($nestedKey) || ! array_key_exists($nestedKey, $subSchema)) {
                    throw new InvalidArgumentException(
                        "Activity metadata key [{$path}.{$nestedKey}] is not permitted for action [{$action}]."
                    );
                }
            }

            foreach ($subSchema as $nestedKey => $nestedDefinition) {
                if (! array_key_exists($nestedKey, $value)) {
                    if ($nestedDefinition['required'] ?? true) {
                        throw new InvalidArgumentException(
                            "Activity metadata key [{$path}.{$nestedKey}] is required for action [{$action}]."
                        );
                    }

                    continue;
                }

                self::assertValue($value[$nestedKey], $nestedDefinition, "{$path}.{$nestedKey}", $action);
            }

            return;
        }

        throw new InvalidArgumentException(
            "Activity metadata value [{$path}] has an unsupported schema type for action [{$action}]."
        );
    }

    /**
     * Mirror Laravel's default `email` rule (RFCValidation) so values accepted
     * by application-level validation are also accepted here. The schema's
     * max:255 check still runs before this format check.
     */
    private static function isValidEmail(string $value): bool
    {
        if (strlen($value) > 254) {
            return false;
        }

        if (preg_match('/[\r\n]/', $value) > 0) {
            return false;
        }

        return (new EmailValidator)->isValid($value, new RFCValidation);
    }
}
