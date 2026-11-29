/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { ButtonInteraction, MessageFlags, PermissionFlagsBits } from "discord.js";
import { Client, Logger, MessageComponent } from "@bastion/tesseract";

import GiveawayModel from "../models/Giveaway.js";
import MessageComponents from "../utils/components.js";
import { drawGiveaway, hasGiveawayEnded, withGiveawayLock } from "../utils/giveaways.js";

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

        const drawn = await withGiveawayLock(interaction.message.id, async () => {
            // an end, unlike a reroll, mustn't draw a giveaway that has ended since the click
            if (!hasGiveawayEnded(interaction.message) && hasGiveawayEnded(await interaction.message.fetch())) return true;

            return drawGiveaway(interaction.message, interaction.guildLocale);
        }).catch((e: Error) => {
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
