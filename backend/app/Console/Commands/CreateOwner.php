<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;

class CreateOwner extends Command
{
    protected $signature = 'app:create-owner';

    protected $description = 'Create the initial owner account';

    public function handle(): int
    {
        if (User::where('role', 'owner')->exists()) {
            $this->error('An owner account already exists.');

            return self::FAILURE;
        }

        $name = trim((string) $this->ask('Owner name'));

        if ($name === '') {
            $this->error('Name cannot be empty.');

            return self::FAILURE;
        }

        $email = strtolower(trim((string) $this->ask('Owner email')));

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
            strlen($password) < 12 ||
            $password !== $confirmation
        ) {
            $this->error('Password must be at least 12 characters and match its confirmation.');

            return self::FAILURE;
        }

        $user = new User();
        $user->name = $name;
        $user->email = $email;
        $user->password = $password;
        $user->role = 'owner';
        $user->is_active = true;
        $user->save();

        $this->info('Initial owner account created successfully.');
        $this->line('Email: '.$user->email);
        $this->line('Role: '.$user->role);

        return self::SUCCESS;
    }
}
