import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export class ProductReviewImageDto {
  @IsString() @MinLength(1) @MaxLength(1000)
  imageUrl!: string;

  @IsOptional() @IsString() @MaxLength(255)
  imagePublicId?: string | null;
}

export class CreateProductReviewDto {
  @Type(() => Number) @IsInt() @Min(1)
  orderId!: number;

  @Type(() => Number) @IsInt() @Min(1) @Max(5)
  rating!: number;

  @IsOptional() @IsString() @MaxLength(2000)
  comment?: string | null;

  @IsOptional() @IsArray() @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => ProductReviewImageDto)
  images?: ProductReviewImageDto[];
}

export class ReviewUploadSignatureDto {
  @Type(() => Number) @IsInt() @Min(1)
  orderId!: number;
}
