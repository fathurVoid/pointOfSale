<?php

namespace App\Support;

final class ActivityAction
{
    public const CASHIER_CREATED = 'cashier.created';

    public const CASHIER_DEACTIVATED = 'cashier.deactivated';

    public const CASHIER_REACTIVATED = 'cashier.reactivated';

    public const CASHIER_PASSWORD_RESET = 'cashier.password_reset';

    public const OWNER_PROVISIONED = 'owner.provisioned';

    public const AUTH_LOGIN = 'auth.login';

    public const AUTH_LOGOUT = 'auth.logout';

    /**
     * @return array<int, string>
     */
    public static function values(): array
    {
        return [
            self::CASHIER_CREATED,
            self::CASHIER_DEACTIVATED,
            self::CASHIER_REACTIVATED,
            self::CASHIER_PASSWORD_RESET,
            self::OWNER_PROVISIONED,
            self::AUTH_LOGIN,
            self::AUTH_LOGOUT,
        ];
    }
}
