import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export class AssistantTurnDto {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString() @MinLength(1) @MaxLength(2000)
  content!: string;

  /** Thẻ sản phẩm đã hiện ở lượt trả lời đó (chỉ với role assistant). */
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsInt({ each: true }) @Min(1, { each: true })
  productIds?: number[];
}

/** Hội thoại do trình duyệt giữ theo phiên; backend không lưu nội dung. */
export class AssistantChatDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => AssistantTurnDto)
  messages!: AssistantTurnDto[];
}
