/*!
 * @author TRACTION (iamtraction)
 * @copyright 2024
 */
import { ApplicationCommandType, MessageContextMenuCommandInteraction, MessageFlags } from "discord.js";
import { Command, Logger } from "@bastion/tesseract";
// eslint-disable-next-line @typescript-eslint/no-require-imports
import translate = require("@iamtraction/google-translate");

class TranslateCommand extends Command {
    constructor() {
        super({
            type: ApplicationCommandType.Message,
            name: "Translate",
            description: "",
        });
    }

    public async exec(interaction: MessageContextMenuCommandInteraction<"cached">): Promise<unknown> {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        if (!interaction.targetMessage.content) {
            return await interaction.editReply({
                content: "This message has no text to translate.",
            });
        }

        // fetch the translation
        const response = await translate(interaction.targetMessage.content, { to: "en" }).catch(Logger.error);

        if (!response) {
            return await interaction.editReply({
                content: "I couldn't translate this message. Try again in a bit.",
            });
        }

        const footer = `\n-# Translated from ${ response.from.language.iso?.toUpperCase() } to English`;

        return await interaction.editReply({
            content: `${ response.text.slice(0, 2000 - footer.length) }${ footer }`,
        });
    }
}

export { TranslateCommand as Command };
