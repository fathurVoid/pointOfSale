<?php

namespace App\Console\Commands;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Support\ActivityAction;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Throwable;

class CreateOwner extends Command
{
    protected $signature = 'app:create-owner';

    protected $description = 'Create an owner account';

    public function handle(ActivityLogger $activityLogger): int
    {
        $name = trim((string) $this->ask('Owner name'));

        if ($name === '') {
            $this->error('Name cannot be empty.');

            return self::FAILURE;
        }

        if (mb_strlen($name) > 100) {
            $this->error('Name may not be greater than 100 characters.');

            return self::FAILURE;
        }

        $email = strtolower(trim((string) $this->ask('Owner email')));

        if (mb_strlen($email) > 255) {
            $this->error('Email may not be greater than 255 characters.');

            return self::FAILURE;
        }

        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error('Please provide a valid email address.');

            return self::FAILURE;
        }

        if (User::where('email', $email)->exists()) {
            $this->error('This email address is already registered.');

            return self::FAILURE;
        }

        $password = $this->secret('Owner password (minimum 12 characters)');
        $confirmation = $this->secret('Confirm owner password');

        if (
            ! is_string($password) ||
            mb_strlen($password) < 12 ||
            $password !== $confirmation
        ) {
            $this->error('Password must be at least 12 characters and match its confirmation.');

            return self::FAILURE;
        }

        $user = new User;
        $user->name = $name;
        $user->email = $email;
        $user->password = $password;
        $user->role = 'owner';
        $user->is_active = true;

        $connection = (new User)->getConnectionName() ?: DB::getDefaultConnection();

        try {
            DB::connection($connection)->transaction(function () use ($user, $activityLogger, $connection) {
                $user->save();

                $activityLogger->record(
                    ActivityAction::OWNER_PROVISIONED,
                    null,
                    ActivityLog::TARGET_USER,
                    (int) $user->getKey(),
                    [
                        'email' => $user->email,
                        'role' => $user->role,
                        'is_active' => (bool) $user->is_active,
                        'source' => 'console',
                    ],
                    $connection,
                );
            });
        } catch (UniqueConstraintViolationException) {
            $this->error('This email address is already registered.');

            return self::FAILURE;
        } catch (Throwable $exception) {
            report($exception);
            $this->error('Owner account could not be created. No changes were saved.');

            return self::FAILURE;
        }

        $this->info('Owner account created successfully.');
        $this->line('Email: '.$user->email);
        $this->line('Role: '.$user->role);

        return self::SUCCESS;
    }
}
