/*!
 * @author TRACTION (iamtraction)
 * @copyright 2024
 */
import { ApplicationCommandType, MessageContextMenuCommandInteraction, MessageFlags } from "discord.js";
import { Client, Command, Logger } from "@bastion/tesseract";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";

import Settings from "../utils/settings.js";

class SentimentCommand extends Command {
    constructor() {
        super({
            type: ApplicationCommandType.Message,
            name: "Sentiment",
            description: "",
            owner: true,
        });
    }

    public async exec(interaction: MessageContextMenuCommandInteraction<"cached">): Promise<unknown> {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        if (!interaction.targetMessage.content) {
            return await interaction.editReply({
                content: "This message has no text to analyze.",
            });
        }

        const sentiment = await this.analyze(interaction).catch(Logger.error);

        return await interaction.editReply({
            content: sentiment ? sentiment.slice(0, 2000) : "I couldn't analyze this message. Try again in a bit.",
        });
    }

    private async analyze(interaction: MessageContextMenuCommandInteraction<"cached">): Promise<string> {
        const systemPrompt = "You are a helpful and informative AI assistant. You will analyze the given text and provide an assessment of its sentiment. Consider the overall tone, specific words and phrases used, and any contextual clues. Your response should be short, concise, objective, and informative.";
        const sentimentPrompt = `Please analyze the following text and provide a assessment of its sentiment: ${ interaction.targetMessage.content }`;

        // use any OpenAI compatible API, i.e. OpenAI, Ollama, etc., if its API key or base URL is present
        if (((interaction.client as Client).settings as Settings).get("openai").apiKey || ((interaction.client as Client).settings as Settings).get("openai").baseURL) {
            const openai = new OpenAI({
                baseURL: ((interaction.client as Client).settings as Settings).get("openai").baseURL || undefined,
                apiKey: ((interaction.client as Client).settings as Settings).get("openai").apiKey || "bastion",
            });

            const response = await openai.chat.completions.create({
                model: ((interaction.client as Client).settings as Settings).get("openai").model,
                messages: [
                    {
                        role: "system",
                        content: systemPrompt,
                    },
                    {
                        role: "user",
                        content: sentimentPrompt,
                    },
                ],
                max_tokens: ((interaction.client as Client).settings as Settings).get("openai").maxTokens,
                user: interaction.member.id,
            });

            return response.choices[0].message.content ?? "";
        }

        // use Gemini if Gemini API key is present
        if (((interaction.client as Client).settings as Settings).get("gemini").apiKey) {
            const gemini = new GoogleGenerativeAI(((interaction.client as Client).settings as Settings).get("gemini").apiKey);
            const geminiModel = gemini.getGenerativeModel({
                model: ((interaction.client as Client).settings as Settings).get("gemini").model,
                systemInstruction: systemPrompt,
                generationConfig: {
                    maxOutputTokens: ((interaction.client as Client).settings as Settings).get("gemini").maxOutputTokens,
                },
            });

            const result = await geminiModel.generateContent(sentimentPrompt);

            return result.response.text();
        }

        // use Claude if Anthropic API key is present
        if (((interaction.client as Client).settings as Settings).get("anthropic").apiKey) {
            const anthropic = new Anthropic({
                apiKey: ((interaction.client as Client).settings as Settings).get("anthropic").apiKey,
            });

            const result = await anthropic.messages.create({
                model: ((interaction.client as Client).settings as Settings).get("anthropic").model,
                system: systemPrompt,
                max_tokens: ((interaction.client as Client).settings as Settings).get("anthropic").maxTokens,
                messages: [
                    {
                        role: "user",
                        content: [
                            {
                                type: "text",
                                text: sentimentPrompt,
                            },
                        ],
                    },
                ],
                metadata: {
                    user_id: interaction.member.id,
                },
            });

            return result.content[0]?.type === "text" ? result.content[0].text : "";
        }

        return "You haven't set up any AI provider yet. Set an API key for OpenAI, Gemini or Anthropic, or the base URL of a self hosted, OpenAI compatible API, such as Ollama.";
    }
}

export { SentimentCommand as Command };
