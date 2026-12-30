import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { TranscriptStatus } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";

export interface TranscriptionResult {
  provider: "openai-whisper" | "deepgram" | "console";
  text: string;
  language: string;
}

@Injectable()
export class TranscriptionService {
  private readonly logger = new Logger(TranscriptionService.name);
  private readonly openaiKey?: string;
  private readonly deepgramKey?: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    this.openaiKey = configService.get<string>("OPENAI_API_KEY");
    this.deepgramKey = configService.get<string>("DEEPGRAM_API_KEY");
  }

  getActiveProvider(): "openai-whisper" | "deepgram" | "console" {
    if (this.deepgramKey?.trim()) return "deepgram";
    if (this.openaiKey?.trim()) return "openai-whisper";
    return "console";
  }

  async getTranscript(attachmentId: string) {
    const transcript = await this.prisma.voiceTranscript.findUnique({
      where: { attachmentId },
    });
    return transcript;
  }

  async transcribeFromUrl(
    audioUrl: string,
    language = "en",
  ): Promise<TranscriptionResult> {
    const provider = this.getActiveProvider();

    if (provider === "deepgram" && this.deepgramKey) {
      const langParam = language === "auto" ? "detect_language=true" : `language=${encodeURIComponent(language)}`;
      const res = await fetch(
        `https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&${langParam}`,
        {
          method: "POST",
          headers: {
            Authorization: `Token ${this.deepgramKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ url: audioUrl }),
        },
      );
      if (!res.ok) {
        throw new Error(`Deepgram API failed (${res.status})`);
      }
      const data = (await res.json()) as any;
      const text =
        data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || "";
      return { provider: "deepgram", text, language };
    }

    if (provider === "openai-whisper" && this.openaiKey) {
      const audioRes = await fetch(audioUrl);
      if (!audioRes.ok) {
        throw new Error(`Unable to fetch audio for transcription (${audioRes.status})`);
      }
      const blob = await audioRes.blob();
      const form = new FormData();
      form.append("file", blob, "audio.webm");
      form.append("model", "whisper-1");
      if (language && language !== "auto") {
        form.append("language", language.split("-")[0]);
      }

      const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.openaiKey}`,
        },
        body: form,
      });
      if (!res.ok) {
        throw new Error(`OpenAI Whisper API failed (${res.status})`);
      }
      const data = (await res.json()) as { text?: string };
      return {
        provider: "openai-whisper",
        text: data.text || "",
        language,
      };
    }

    this.logger.log(
      `[Transcription Dev Simulation] No DEEPGRAM_API_KEY or OPENAI_API_KEY set (language=${language}).`,
    );
    return {
      provider: "console",
      language,
      text: "[Simulated transcript — configure DEEPGRAM_API_KEY or OPENAI_API_KEY for live speech-to-text]",
    };
  }

  async transcribeAttachment(
    attachmentId: string,
    language = "en",
    audioUrl?: string,
  ) {
    const attachment = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
    });
    if (!attachment) {
      throw new NotFoundException("Attachment not found");
    }

    const provider = this.getActiveProvider();

    await this.prisma.voiceTranscript.upsert({
      where: { attachmentId },
      create: {
        attachmentId,
        language,
        provider,
        status: TranscriptStatus.PENDING,
      },
      update: {
        language,
        provider,
        status: TranscriptStatus.PENDING,
        errorMessage: null,
      },
    });

    try {
      const result = audioUrl
        ? await this.transcribeFromUrl(audioUrl, language)
        : {
            provider,
            language,
            text: "[Simulated transcript — provide audioUrl or configure DEEPGRAM_API_KEY / OPENAI_API_KEY]",
          };

      return this.prisma.voiceTranscript.update({
        where: { attachmentId },
        data: {
          provider: result.provider,
          language: result.language,
          text: result.text,
          status: TranscriptStatus.COMPLETED,
          errorMessage: null,
        },
      });
    } catch (err: any) {
      return this.prisma.voiceTranscript.update({
        where: { attachmentId },
        data: {
          status: TranscriptStatus.FAILED,
          errorMessage: err?.message || "Transcription failed",
        },
      });
    }
  }
}
