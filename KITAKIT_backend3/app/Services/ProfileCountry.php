<?php

namespace App\Services;

use App\Exceptions\ApiException;

final class ProfileCountry
{
    public static function validate(mixed $value): string
    {
        if (!is_string($value)) {
            throw ApiException::validation(['country' => 'Select your country / territory.']);
        }
        $name = trim($value);
        $countries = json_decode(file_get_contents(APPPATH . 'Config/countries.json'), true, 512, JSON_THROW_ON_ERROR);
        foreach ($countries as $country) {
            if ($country['name'] === $name) return $name;
        }
        throw ApiException::validation(['country' => 'Select a country / territory from the list.']);
    }
}
