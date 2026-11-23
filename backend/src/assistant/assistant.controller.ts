import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { AssistantChatDto } from './assistant.dto';
import { AssistantRateLimitGuard } from './assistant-rate-limit.guard';
import { AssistantService } from './assistant.service';

@Controller('api/assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  /** Trạng thái để giao diện biết đang chạy AI hay chế độ tra cứu dự phòng. */
  @Get('status')
  status() { return { aiEnabled: this.assistant.aiEnabled }; }

  /** Công khai cho cả khách chưa đăng nhập; chỉ đọc dữ liệu sản phẩm công khai. */
  @Post('chat')
  @HttpCode(200)
  @UseGuards(AssistantRateLimitGuard)
  chat(@Body() body: AssistantChatDto) {
    return this.assistant.chat(body.messages);
  }
}
