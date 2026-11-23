import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard, AuthRequest } from '../auth/auth.guard';
import { ChatService } from './chat.service';

@Controller('api/chat')
@UseGuards(AuthGuard)
export class ChatController {
  constructor(private readonly chat: ChatService) {}
  @Get('threads') threads(@Req() req: AuthRequest) { return this.chat.listThreads(req.user); }
  @Get('unread') unread(@Req() req: AuthRequest) { return this.chat.unread(req.user); }
  @Get('messages') messages(@Req() req: AuthRequest, @Query('customerId') id?: string) { return this.chat.messages(req.user, id ? Number(id) : undefined); }
  @Post('messages') send(@Req() req: AuthRequest, @Body() body: { body?: string; customerId?: number }) { return this.chat.send(req.user, body); }
  @Post('messages/image')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  sendImage(@Req() req: AuthRequest, @Body('body') body: string, @Body('customerId') customerId: string | undefined, @UploadedFile() file?: { buffer: Buffer; size: number; mimetype: string }) {
    return this.chat.sendImage(req.user, { body, customerId: customerId ? Number(customerId) : undefined }, file);
  }
  @Patch('messages/:id') edit(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number, @Body() body: { body?: string }) { return this.chat.editMessage(req.user, id, body.body); }
  @Delete('messages/:id') delete(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) { return this.chat.deleteMessage(req.user, id); }
  @Post('read') read(@Req() req: AuthRequest, @Body() body: { customerId?: number }) { return this.chat.markConversationRead(req.user, body.customerId); }
  @Post('clear') clear(@Req() req: AuthRequest, @Body() body: { customerId?: number }) { return this.chat.clearConversation(req.user, body.customerId); }
}
