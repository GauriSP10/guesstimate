# Guesstimate privacy policy

Last updated: 16 December 2026

Guesstimate is a Chrome extension game that practices estimating. It has no accounts, no ads, no analytics and no tracking. This page says exactly what it stores and what it sends.

## What stays on your device

Stored only in your browser (`chrome.storage.local`, never synced to your Google account):

- your game progress and answers, your settings, your chosen colors and light or dark mode
- your custom topics, and which questions you have already seen
- your recommend votes ("yes" or "no") for questions
- a Groq API key, only if you choose to paste one into Settings

You can remove all of it by removing the extension, or by using the "Clear key" button for the key.

## What is sent to other servers

Guesstimate can write new questions using an AI service called Groq. To do that it sends a short request containing:

- a question category, or a custom topic you typed, and a list of recent question titles (so it does not repeat them)

It does **not** send your name, email, answers, scores, browsing activity or any identifier.

This happens in one of two ways:

1. **Through the Guesstimate server** (a small service running on Cloudflare). It adds a shared key and forwards the request to Groq. This is the default and needs nothing from you.
2. **Directly to Groq,** if you paste your own Groq key in Settings. Your key is sent to Groq only, as part of that request, and is never sent to the Guesstimate server.

The Guesstimate server also keeps a shared pool of AI-written questions so they can be reused:

- AI questions made through the shared server are saved in the pool (the question text only). Questions about your custom topics, and questions made with your own key, are never saved there.
- When you press "Recommend this question" yes or no, the server adds one to a count for that question. The count is anonymous: it is not tied to you or your device.
- To limit abuse, the server counts requests by network address. These counters are deleted within about an hour. The network address is not stored with questions or votes.

The services involved have their own policies: Groq (groq.com) and Cloudflare (cloudflare.com).

## What we do not do

We do not sell or share data, build profiles, show ads, or read your browsing. We do not use remote code: everything the extension runs is in the package you installed.

## Children

Guesstimate is suitable for all ages and collects no personal information. Custom topics are filtered, and the AI is told to keep questions suitable for all ages, but AI-written content can be wrong or unsuitable on rare occasions. Answers are estimates, not facts.

## Questions or removal requests

Contact: **gprabhakar1820@gmail.com**

If a question in the shared pool is wrong or unsuitable, tell us its text and we will remove it.

## Changes

If this policy changes, the date above changes and the new version is published with the extension.
