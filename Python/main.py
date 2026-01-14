import discord
from discord import app_commands
from discord.ext import commands
import os
from dotenv import load_dotenv

from verify import verify_transaction
from db import init_db, get_panel, upsert_panel

load_dotenv()
init_db()

TOKEN = os.getenv("DISCORD_TOKEN")

GUILD_ID = int(os.getenv("GUILD_ID"))
CUSTOMER_ROLE_ID = int(os.getenv("CUSTOMER_ROLE_ID"))
ADMIN_ROLE_ID = int(os.getenv("ADMIN_ROLE_ID"))
VERIFY_CHANNEL_ID = int(os.getenv("VERIFY_CHANNEL_ID"))

intents = discord.Intents.default()
intents.members = True
intents.guilds = True
intents.message_content = False

bot = commands.Bot(command_prefix="!", intents=intents)

def has_admin_role(member: discord.Member) -> bool:
    return any(r.id == ADMIN_ROLE_ID for r in member.roles)


class VerifyModal(discord.ui.Modal, title="Verify Access"):
    txn = discord.ui.TextInput(
        label="Transaction ID",
        placeholder="txn_abc123",
        required=True,
        max_length=64,
    )

    async def on_submit(self, interaction: discord.Interaction):
        txn_id = self.txn.value.strip()
        user_id = str(interaction.user.id)

        ok, result = verify_transaction(txn_id, user_id)

        if not ok:
            await interaction.response.send_message(result, ephemeral=True)
            return

        role = interaction.guild.get_role(CUSTOMER_ROLE_ID)
        if role is None:
            await interaction.response.send_message(
                "Customer role not found. Check CUSTOMER_ROLE_ID.",
                ephemeral=True,
            )
            return

        member = interaction.guild.get_member(interaction.user.id)
        if member is None:
            await interaction.response.send_message("Could not resolve member.", ephemeral=True)
            return

        await member.add_roles(role, reason="Purchase verification")
        await interaction.response.send_message("Verified.", ephemeral=True)


class VerifyButton(discord.ui.View):
    def __init__(self):
        super().__init__(timeout=None)

    @discord.ui.button(
        label="Verify",
        style=discord.ButtonStyle.success,
        custom_id="verify_button_v1",
    )
    async def verify(self, interaction: discord.Interaction, button: discord.ui.Button):
        await interaction.response.send_modal(VerifyModal())


async def ensure_verify_panel(guild: discord.Guild):
    channel = guild.get_channel(VERIFY_CHANNEL_ID)
    if channel is None:
        return

    panel = get_panel(str(guild.id))
    if panel:
        saved_channel_id, saved_message_id = panel

        if str(saved_channel_id) == str(VERIFY_CHANNEL_ID):
            try:
                msg = await channel.fetch_message(int(saved_message_id))
                embed = discord.Embed(
                    title="Verification",
                    description="Click Verify and enter your transaction ID to get your role.",
                )
                await msg.edit(embed=embed, view=VerifyButton(), content=None)
                return
            except Exception:
                pass

    embed = discord.Embed(
        title="Verification",
        description="Click Verify and enter your transaction ID to get your role.",
    )
    msg = await channel.send(embed=embed, view=VerifyButton())
    upsert_panel(str(guild.id), str(channel.id), str(msg.id))


GUILD_OBJ = discord.Object(id=GUILD_ID)

@bot.tree.command(name="verify", description="Verify a transaction ID", guild=GUILD_OBJ)
@app_commands.describe(txn_id="Your transaction ID")
async def verify_cmd(interaction: discord.Interaction, txn_id: str):
    ok, result = verify_transaction(txn_id.strip(), str(interaction.user.id))

    if not ok:
        await interaction.response.send_message(result, ephemeral=True)
        return

    role = interaction.guild.get_role(CUSTOMER_ROLE_ID)
    if role is None:
        await interaction.response.send_message(
            "Customer role not found. Check CUSTOMER_ROLE_ID.",
            ephemeral=True,
        )
        return

    member = interaction.guild.get_member(interaction.user.id)
    if member is None:
        await interaction.response.send_message("Could not resolve member.", ephemeral=True)
        return

    await member.add_roles(role, reason="Purchase verification")
    await interaction.response.send_message("Verified.", ephemeral=True)


@bot.event
async def on_ready():
    bot.add_view(VerifyButton())

    await bot.tree.sync(guild=GUILD_OBJ)

    guild = bot.get_guild(GUILD_ID)
    if guild:
        await ensure_verify_panel(guild)

    print(f"Bot online as {bot.user}")

bot.run(TOKEN)
