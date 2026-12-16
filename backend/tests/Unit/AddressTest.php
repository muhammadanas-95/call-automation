<?php

namespace Tests\Unit;

use App\Support\Address;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class AddressTest extends TestCase
{
    public static function addresses(): array
    {
        return [
            'autofill repeated the line' => ["main road zafarcolony sargodha\nmain road zafarcolony sargodha", 'main road zafarcolony sargodha'],
            'pasted twice on one line' => ['main road zafarcolony sargodha main road zafarcolony sargodha', 'main road zafarcolony sargodha'],
            'multi-line address' => ["House 12\n Street 4 ,, Johar Town", 'House 12, Street 4, Johar Town'],
            'repeat in another case' => ['House 5, Model Town, house 5', 'House 5, Model Town'],
            'extra spaces' => ['  Flat 3,   Bahria   Town  ', 'Flat 3, Bahria Town'],
            'already clean' => ['House 12, Street 4, Johar Town', 'House 12, Street 4, Johar Town'],
            'urdu' => ["مین روڈ ظفر کالونی\nمین روڈ ظفر کالونی", 'مین روڈ ظفر کالونی'],
        ];
    }

    #[DataProvider('addresses')]
    public function test_clean(string $input, string $expected): void
    {
        $this->assertSame($expected, Address::clean($input));
    }
}
