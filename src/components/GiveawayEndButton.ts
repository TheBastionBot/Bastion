/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { ButtonInteraction, MessageFlags, PermissionFlagsBits } from "discord.js";
import { Client, Logger, MessageComponent } from "@bastion/tesseract";

import GiveawayModel from "../models/Giveaway.js";
import MessageComponents from "../utils/components.js";
import { drawGiveaway } from "../utils/giveaways.js";

class GiveawayEndButton extends MessageComponent {
    constructor() {
        super({
            id: MessageComponents.GiveawayEndButton,
            scope: "guild",
            userPermissions: [ PermissionFlagsBits.ManageChannels ],
        });
    }

    public async exec(interaction: ButtonInteraction<"cached">): Promise<void> {
        // the draw can outlast the interaction's response window
        await interaction.deferUpdate();

        const drawn = await drawGiveaway(interaction.message, interaction.guildLocale).catch((e: Error) => {
            Logger.error(e);
            return false;
        });

        if (!drawn) {
            await interaction.followUp({
                content: (interaction.client as Client).locales.getText(interaction.locale, "giveawayEndError"),
                flags: MessageFlags.Ephemeral,
            }).catch(Logger.ignore);
            return;
        }

        await GiveawayModel.findByIdAndDelete(interaction.message.id).catch(Logger.error);
    }
}

export { GiveawayEndButton as MessageComponent };
