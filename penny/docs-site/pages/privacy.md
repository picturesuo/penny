---
title: Privacy
description: What Penny sends, where it goes, what stays on your computer, and how to delete it.
---

Penny runs on your computer and has no server of its own.
It needs no Penny account, sends no usage events, and its maker never receives your work.
What leaves your computer goes to the services below, and most of them only once you turn them on.

This page covers the Penny app and this site.
It was last changed on December 25, 2026.

| What leaves | Who gets it | When |
| --- | --- | --- |
| Your messages and what the crew reads for a task | The AI provider you signed in to | Whenever your first mate or crew works |
| What you say feels off, and names from your idea trees | The model answering decisions | Only once you turn on **Find what feels off** |
| Your project's branches and pull requests | Where the project lives, such as GitHub | When the crew delivers work there |
| A request for the newest version, with no ID | GitHub | Every few hours, in a downloaded copy |
| A card you share as a link, sealed | Infinitary Labs' share service | When you press **Create link** |
| Card alerts for your phone, sealed | Infinitary Labs' alert service, then Apple or Google | Only once a phone you added asks for them |
| Usage events | Nobody | Never |

Penny is built on Infinitary, an open source app by Infinitary Labs, and still uses two of that company's services: card links and phone alerts.
Both get only sealed content they cannot read, and Penny works without either.

## Your work goes to the provider you chose

Your first mate and your crew think through the AI subscriptions you signed in to.
Your messages, and what a crewmate reads of your project to do its task, go to that provider under its own terms.
With Claude, Penny uses the Claude Code you installed, signed in to your own account.
With a custom provider, it goes to the address you entered.
With Amazon Bedrock sent through your organization's address, it goes to that address instead of AWS.

Penny also asks your provider how much of your plan is left and which models it offers, and reads a public list of models from `pi.dev`, with nothing about you.
Your sign-ins stay on your computer.

## Web searches and pictures

When a crewmate searches the web, the words it searches for go to a source you allow in Settings → **Intelligence** → **Web search**: OpenAI or Anthropic through your plan, Exa with no account, or Brave Search or Exa with a key you added.
When it makes a picture, the prompt and the reference pictures it names go to OpenAI or xAI through your plan.
Turn either one off there and nothing goes.
See [Web search](/subscriptions-and-quota/#web-search) and [Image generation](/subscriptions-and-quota/#image-generation).

A task's browser visits the sites its work needs, and those sites see a visit as they see any other.
See [The crew's browser](/the-crews-browser/).

## Your projects go where they live

A crewmate works in a copy of your project on your computer.
When its work becomes a pull request, its branch goes to where your project lives, such as GitHub, GitLab or Bitbucket.
A project kept only on your computer stays there.
To do its task, a crewmate may fetch what your project needs, such as packages, the way you would by hand.

The GitHub sign-in uses a sign-in app that Infinitary Labs registered with GitHub, so GitHub's approval page names Infinitary.
The sign-in itself passes only between your computer and GitHub.

While Penny may ask you for a star on GitHub, it checks once a day through your GitHub sign-in whether you gave one.

## Your other computers and your phone

The computers and phones you add talk to the computer where your first mate lives.
Penny does not open that computer to the internet.
A sign-in you type for another computer goes to that computer once, and the computer where your first mate lives keeps no copy.
If you turn on built-in Tailscale, your computers also reach Tailscale's servers.
See [Your other computers](/your-other-computers/).

A phone that asks for card alerts gets them through Infinitary Labs' alert service, and then Apple or Google.
Your computer seals each alert so only that phone can open it.
The service sees the phone's push address and that an alert was sent, never its words.
[Infinitary Labs' privacy policy](https://getinfinitary.com/privacy) covers that service.

## A card you share as a link

When you press **Create link** or **Update link**, that card goes to Infinitary Labs' share service.
It is sealed on your computer with a key that is part of the link, so the service cannot read it, but anyone with the whole link can.
It carries only what the Share panel showed you.
Votes and notes on the page are sealed the same way.
**End link** deletes it all, and every link ends by itself.

Opening a card's **⋯** menu can also ask that service whether it takes links, with nothing of the card.
See [Share a card as a link](/share-a-card/).

## Integrations you connect

An integration you connect in Settings → **Integrations**, such as Slack or Linear, is reached with its own sign-in, which stays on the computer you signed in on.
Your first mate and crew use it only once you connect it.
See [Integrations](/integrations/).

## Decision models you turn on

Settings → **Intelligence** → **Models** → **Decisions** can let a model you turn on answer Penny's own decision questions, such as Jev from TypeSafe or Gemini Decision 1 from Google.
A question can hold task details, your replies, nearby conversation and code, and goes to that maker with your key.
On a Google AI Studio free-tier key, Google may use what is sent to improve its products, and people may read it.
Each is off until you add a key and accept its approval screen.

One more question waits for its own approval, **Find what feels off** in the same place.
Once you turn it on and say what feels off in what you are building, in the idea tree or to your first mate, your words and the names of up to 100 pieces of your idea trees, with the part and need above them, go to the model answering decisions.
That is a provider you signed in to, or a decision model you added.
Turned off, the search asks no model and goes by your words alone.
See [The idea tree](/idea-tree/#what-feels-off).

## Calls with your first mate

Dictation turns your voice into words on your computer, after a one-time download of its speech model from Hugging Face.

A call is the one time your voice leaves.
While a call you started is on, what you say, the card in front of you and the spoken replies go to the voice model you picked: xAI, Google, OpenAI, Amazon, or OpenRouter, which passes them on to xAI.
Nothing goes until you accept that provider's approval screen.
Penny keeps the words as text on your computer and never keeps the sound.

## Usage reports you or your company set up

Penny sends usage records to no one unless a report is set up:

- A reporting connection you add in Settings → **Intelligence** sends your crew's usage to the tool you name, with the email of your Claude Code sign-in.
  Your words go too only if you turn on **Send prompts and replies too**.
- If your company set up usage reporting for Claude Code on your computer, Penny sends its own usage to the same place, so the company sees all of it.
  When an administrator manages that setup, it also gets errors, the pages and files the crew's browser opened, integration calls, shell commands, and the computer's name and account.
- An administrator can also serve a policy from an address of their own, which Penny asks for that policy with its version and nothing about you.

Settings → **Usage** names where usage goes.
[Manage Penny in your organization](/manage-in-your-organization/) lists every record.

## Update checks

A downloaded copy of Penny looks for a new version every few hours on GitHub, which hosts Penny's releases.
A copy you built from source asks GitHub for new commits instead, and only when you run it with `pnpm dev`.
Neither check carries an ID, a daily mark or anything about you.
As with any request, GitHub sees your network address.
On Windows without Git, Penny offers to download Git for Windows from GitHub.

## Diagnostics sends nothing

Settings → **General** → **Sharing** still has the **Diagnostics** switch Penny got from Infinitary.
In Penny it has nowhere to send: events stay on your computer, and **What would leave this computer** lists them.
**Report** on a phone sends nothing either, and its sheet says so.

## Feedback you send

When you type `/feedback`, a crewmate drafts an issue for Penny's public project on GitHub.
It leaves out your names, folders, projects and sign-ins, and Penny refuses a draft that holds one it knows, an email address or a key.
Before you publish, only a search for similar issues goes to GitHub.
Your click on **Submit feedback** publishes the issue under your own GitHub account, where anyone can read it.
See [Get help](/get-help/#send-feedback-from-the-app).

## Secrets

Values you keep in Settings → **Secrets** stay on the computer where your first mate lives.
Penny never shows one to your first mate or crew.
A program you allow to use one gets it, and may send it where that program goes.
See [Secrets](/secrets/).

## What stays, and how to delete it

Your conversations, tasks, idea trees, settings and sign-ins stay in Penny's folder on your computer until you delete them.
**Purge task data** in Settings → **General** removes your tasks, and **Reset Penny** removes everything Penny keeps there.
See [Update and remove Penny](/update-and-remove/).
What a provider or service above already received follows that service's own terms.

## This site

This site sets no cookies, counts no visitors and loads nothing from other sites.
It is hosted by GitHub Pages, and GitHub logs visitors' network addresses for security.

## Questions

Ask in a [GitHub issue](https://github.com/picturesuo/penny/issues), which is public.
Report a security problem privately from the project's [Security tab](https://github.com/picturesuo/penny/security).
A change to this page is a public commit, so its whole history can be read.
