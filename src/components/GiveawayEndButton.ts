/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { ButtonInteraction, PermissionFlagsBits } from "discord.js";
import { Logger, MessageComponent } from "@bastion/tesseract";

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
        // fetch message
        await interaction.message.fetch().catch(Logger.ignore);

        if (await drawGiveaway(interaction.message, interaction.guildLocale)) {
            await GiveawayModel.findByIdAndDelete(interaction.message.id).catch(Logger.error);
        }

        await interaction.deferUpdate();
    }
}

export { GiveawayEndButton as MessageComponent };
