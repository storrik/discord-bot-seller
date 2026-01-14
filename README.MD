# Discord Bot (Python + Node.js)

This repository contains a **Discord verification bot built by the Storrik team** for sellers using **Storrik**.

**This is NOT the official Storrik Discord bot.**  
This bot is provided as a **self-hosted tool** for sellers who want to automatically grant Discord roles to customers after a successful purchase.

Storrik does **not host or run this bot for you**. Sellers must deploy and manage it themselves.


---

## Implementations

This project includes **two implementations**, located in separate folders.

### Node.js Version
- Built using the official **Storrik SDK**
- Uses `discord.js`
- Uses ES Modules
- Recommended for JavaScript / Node environments

### Python Version
- Built using **raw HTTP requests** to the Storrik API
- Uses `discord.py`
- Recommended for Python environments or minimal setups

Both versions:
- Share the **same `.env` configuration schema**
- Use the same verification logic
- Store data locally using SQLite

---

## Environment Variables

Both implementations use the **same environment variable layout**.


```env
DISCORD_TOKEN=

STORRIK_API_KEY=

GUILD_ID=
VERIFY_CHANNEL_ID=

CUSTOMER_ROLE_ID=
ADMIN_ROLE_ID=
```

---

# Deploying

## Python Version

### Requirements
- Python 3.10+
- pip

### Install dependencies
```bash
pip install discord.py requests python-dotenv
```
### Run
```bash
python main.py
```

## Node.js Version

### Requirements
- Node.js 18+
- npm

### Install dependencies
```bash
npm install
```
### Run
```bash
npm run start
```

---
