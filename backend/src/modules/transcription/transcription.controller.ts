import { Controller, Get, Post, Param, Body, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { TranscriptionService } from "./transcription.service";

class TranscribeRequestDto {
  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsString()
  audioUrl?: string;
}

@ApiTags("Voice Transcription")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("attachments/:attachmentId")
export class TranscriptionController {
  constructor(private readonly transcriptionService: TranscriptionService) {}

  @Post("transcribe")
  @ApiOperation({ summary: "Transcribe a voice/audio attachment (Deepgram / Whisper / dev fallback)" })
  async transcribe(
    @Param("attachmentId") attachmentId: string,
    @Body() dto: TranscribeRequestDto,
  ) {
    const data = await this.transcriptionService.transcribeAttachment(
      attachmentId,
      dto.language || "en",
      dto.audioUrl,
    );
    return { message: "Transcription processed", data };
  }

  @Get("transcript")
  @ApiOperation({ summary: "Get stored transcript for an audio attachment" })
  async getTranscript(@Param("attachmentId") attachmentId: string) {
    const data = await this.transcriptionService.getTranscript(attachmentId);
    return { message: "Transcript retrieved", data };
  }
}
