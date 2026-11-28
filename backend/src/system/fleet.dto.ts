import { PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsInt, IsNumber, IsOptional, IsIn, IsString, Max, MaxLength, Min, MinLength, Matches } from 'class-validator';

export class CreateDriverDto {
  @IsString() @MinLength(2) @MaxLength(120)
  name!: string;

  @IsString() @Matches(/^0(?:3[2-9]|5[25689]|7[056789]|8[1-9]|9[0-9])\d{7}$/, { message: 'Số điện thoại phải gồm 10 chữ số và có đầu số di động Việt Nam hợp lệ.' })
  phone!: string;

  @IsOptional() @IsEmail() @MaxLength(120)
  email?: string | null;

  @IsString() @MinLength(8) @MaxLength(128)
  password!: string;

  @IsOptional() @IsBoolean()
  active?: boolean;
}

export class UpdateDriverDto extends PartialType(CreateDriverDto) {}

export class CreateVehicleDto {
  @IsString() @MinLength(3) @MaxLength(20)
  plate!: string;

  @IsNumber() @Min(0.01) @Max(9999)
  capacity_m3!: number;

  @IsNumber() @Min(1) @Max(999999)
  capacity_kg!: number;

  @IsOptional() @IsIn(['STANDARD', 'EXPRESS'])
  delivery_type?: 'STANDARD' | 'EXPRESS';

  @IsOptional() @IsBoolean()
  active?: boolean;

  @IsOptional() @IsArray() @ArrayMaxSize(2) @IsInt({ each: true })
  driver_ids?: number[];
}

export class UpdateVehicleDto extends PartialType(CreateVehicleDto) {}

export class UpdateWarehouseDto {
  @IsString() @Matches(/\S/) @MaxLength(120)
  name!: string;

  @IsString() @Matches(/\S/) @MaxLength(255)
  address!: string;

  @IsNumber() @Min(-90) @Max(90)
  lat!: number;

  @IsNumber() @Min(-180) @Max(180)
  lng!: number;
}
