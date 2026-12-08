"use strict";
/* Seuss Talk: room chat and opt-in WebRTC voice. Browser bundle uses only a Supabase publishable key. */
(() => {
  const PROJECT_URL = "https://cihzaevtdoquseoxxdqf.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_TKOD-qL58VJU9c4R952W_w_Tw7qbqgL";
  const DASH_AUTH = "https://supabase.com/dashboard/project/cihzaevtdoquseoxxdqf/auth/providers";
  const DASH_REALTIME = "https://supabase.com/dashboard/project/cihzaevtdoquseoxxdqf/realtime/settings";
  const $ = (id) => document.getElementById(id);
  const dlg = $("seuss-talk");
  if (!dlg) return;

  let client = null, user = null, profile = null, room = null;
  const openRooms = new Map();
  let messagesChannel = null, voiceChannel = null, controlChannel = null, localStream = null;
  let controlReady = false;
  let voicePeers = new Map(), remoteAudios = new Map(), remoteVideos = new Map(), candidateQueues = new Map();
  let cameraStream = null, screenStream = null;
  // Bumped by every stop, so a start still waiting on capture cannot commit.
  let shareSeq = 0;
  // Peers currently sending their screen, so their tile can say so.
  const screenSharers = new Set();
  const mutedUsers = new Set();
  let voiceActive = false, muted = false, ownerMuted = false, initialized = false;

  function status(message, bad = false) {
    const el = $("talk-status");
    el.textContent = message;
    el.classList.toggle("bad", !!bad);
  }
  function show(el, yes) { $(el).hidden = !yes; }
  function isRoomOwner(userId) { return !!room && room.created_by === userId; }
  function appendOwnerBadge(parent) {
    parent.append(node("span", "talk-owner-badge", "OWNER"));
  }
  function updateRoomComposer() {
    const input = $("talk-message-input");
    const send = $("talk-message-form").querySelector('button[type="submit"]');
    input.disabled = ownerMuted;
    send.disabled = ownerMuted;
    input.placeholder = ownerMuted ? "Muted by the room owner" : "Write a message…";
    $("talk-join-voice").disabled = ownerMuted;
    $("talk-join-voice").textContent = ownerMuted ? "Muted by owner" : "Join voice";
    $("talk-join-camera").disabled = ownerMuted;
    $("talk-join-camera").textContent = ownerMuted ? "Camera unavailable (muted)" : "📷 Join with webcam";
    renderShare();
  }
  function updateMicButton() {
    const button = $("talk-mute");
    button.hidden = !voiceActive || !localStream?.getAudioTracks().length;
    button.disabled = ownerMuted;
    button.textContent = ownerMuted ? "Muted by owner" : (muted ? "Unmute mic" : "Mute mic");
  }
  function node(tag, cls, value) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value !== undefined) el.textContent = value;
    return el;
  }
  function explainSetup(message) {
    $("talk-setup").hidden = false;
    $("talk-setup-message").textContent = message;
    $("talk-auth").hidden = true;
    $("talk-app").hidden = true;
  }

  async function boot() {
    if (initialized) return;
    initialized = true;
    status("Connecting to Seuss Talk…");
    try {
      const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
      client = createClient(PROJECT_URL, PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      if (sessionData.session) {
        user = sessionData.session.user;
      } else {
        const { data, error } = await client.auth.signInAnonymously();
        if (error) {
          const msg = String(error.message || error);
          if (/anonymous|disabled|not enabled|signups not allowed/i.test(msg)) {
            explainSetup("Anonymous sign-ins are not enabled yet. In Supabase, open Authentication → Sign In / Providers → Anonymous Sign-Ins and turn it on. Then open Realtime Settings and turn OFF “Allow public access” so voice-room channels use their member checks.");
            $("talk-auth-link").href = DASH_AUTH;
            $("talk-realtime-link").href = DASH_REALTIME;
            return;
          }
          throw error;
        }
        user = data.user;
      }
      // Ensure the current guest JWT is available to private Realtime channels.
      await client.realtime.setAuth();
      await loadProfile();
    } catch (err) {
      status("Could not connect: " + String(err && err.message || err), true);
      initialized = false;
    }
  }

  async function loadProfile() {
    // The site-wide welcome dialog already created/confirmed this profile.
    const { data, error } = await client.from("profiles")
      .select("display_name").eq("id", user.id).maybeSingle();
    if (error) throw error;
    profile = data ? { display_name: data.display_name } : null;
    $("talk-current-name").textContent = profile ? profile.display_name : "";
    show("talk-setup", false);
    show("talk-auth", !profile);
    show("talk-app", !!profile);
    if (profile) {
      status("Welcome back, " + profile.display_name + "!");
      await listRooms();
    } else {
      $("talk-name").value = "";
      status("Choose a username to join Seuss Talk.");
    }
  }

  async function saveName(event) {
    event.preventDefault();
    const name = $("talk-name").value.trim();
    if (name.length < 2 || name.length > 24) {
      status("Your username must be between 2 and 24 characters.", true);
      return;
    }
    const { error } = await client.rpc("set_display_name", { p_name: name });
    if (error) { status(error.message, true); return; }
    profile = { display_name: name };
    $("talk-current-name").textContent = name;
    show("talk-auth", false);
    show("talk-app", true);
    status("Welcome to Seuss Talk.");
    await listRooms();
  }

  async function listRooms() {
    status("Loading rooms…");
    const { data, error } = await client.from("rooms")
      .select("id,name,is_public,created_at,created_by")
      .order("created_at", { ascending: false }).limit(window.settings && window.settings.performanceMode ? 30 : 60);
    if (error) { status(error.message, true); return; }
    const { data: memberships, error: memberError } = await client.from("room_members")
      .select("room_id").eq("user_id", user.id);
    if (memberError) { status(memberError.message, true); return; }
    const mine = new Set((memberships || []).map(x => x.room_id));
    const list = $("talk-room-list");
    list.replaceChildren();
    if (!data || !data.length) list.append(node("p", "talk-muted", "No rooms yet. Create the first one!"));
    for (const item of data || []) {
      const card = node("div", "talk-room-card");
      const info = node("div", "talk-room-info");
      info.append(node("strong", "", item.name));
      info.append(node("span", "talk-muted", item.is_public ? "Open room" : "Password protected"));
      const action = node("button", "chip talk-small", mine.has(item.id) ? "Open" : "Join");
      action.type = "button";
      action.addEventListener("click", () => mine.has(item.id) ? openRoom(item) : joinRoom(item));
      card.append(info, action);
      list.append(card);
    }
    status((data || []).length + " room(s) available.");
  }

  function renderRoomTabs() {
    const roomsTab = $("talk-rooms-tab");
    const tabs = $("talk-room-tabs");
    tabs.replaceChildren();
    const roomsActive = !room;
    roomsTab.classList.toggle("active", roomsActive);
    roomsTab.setAttribute("aria-selected", String(roomsActive));

    for (const item of openRooms.values()) {
      const wrapper = node("div", "talk-tab-item");
      const tab = node("button", "talk-tab", item.name);
      tab.type = "button";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(!!room && room.id === item.id));
      tab.dataset.roomTab = item.id;
      tab.classList.toggle("active", !!room && room.id === item.id);

      const close = node("button", "talk-tab-close", "×");
      close.type = "button";
      close.dataset.closeRoomTab = item.id;
      close.setAttribute("aria-label", "Close " + item.name + " tab");
      close.title = "Close tab";

      wrapper.append(tab, close);
      tabs.append(wrapper);
    }
  }

  async function showRoomsTab() {
    await leaveVoice();
    if (messagesChannel) {
      await client.removeChannel(messagesChannel);
      messagesChannel = null;
    }
    if (controlChannel) {
      await client.removeChannel(controlChannel);
      controlChannel = null;
      controlReady = false;
    }
    room = null;
    ownerMuted = false;
    mutedUsers.clear();
    updateRoomComposer();
    show("talk-room-view", false);
    show("talk-rooms-view", true);
    renderRoomTabs();
    await listRooms();
  }

  async function closeRoomTab(roomId) {
    openRooms.delete(roomId);
    if (room && room.id === roomId) {
      await showRoomsTab();
      return;
    }
    renderRoomTabs();
  }

  async function createRoom(event) {
    if (event && typeof event.preventDefault === "function") event.preventDefault();
    const button = $("talk-create-button");
    if (!client || !user) { status("Still connecting. Close Seuss Talk and open it again.", true); return; }
    const name = $("talk-room-name").value.trim();
    const password = $("talk-lock").checked ? $("talk-room-password").value : null;
    if (name.length < 2 || name.length > 48) { status("Room name must be between 2 and 48 characters.", true); return; }
    if ($("talk-lock").checked && (!password || password.length < 6)) { status("Use a room password with at least 6 characters.", true); return; }
    if (button) { button.disabled = true; button.textContent = "Creating…"; }
    status("Creating your room…");
    try {
      const { data, error } = await client.rpc("create_room", { p_name: name, p_password: password });
      if (error) throw error;
      if (!data) throw new Error("The server did not return a room ID. Please try again.");
      $("talk-room-name").value = "";
      $("talk-room-password").value = "";
      $("talk-lock").checked = false;
      $("talk-room-password").hidden = true;
      await listRooms();
      const { data: created, error: roomError } = await client.from("rooms").select("id,name,is_public,created_by,created_at").eq("id", data).single();
      if (roomError) throw roomError;
      await openRoom(created);
      status("Room created successfully.");
    } catch (err) {
      status("Could not create room: " + String(err && err.message || err), true);
    } finally {
      if (button) { button.disabled = false; button.textContent = "Create room"; }
    }
  }
  async function joinRoom(item) {
    let password = null;
    if (!item.is_public) {
      password = window.prompt("This room is password protected. Enter its password:");
      if (password === null) return;
    }
    const { error } = await client.rpc("join_room", { p_room_id: item.id, p_password: password });
    if (error) { status(error.message, true); return; }
    await openRoom(item);
  }

  function messageCard(message) {
    const card = node("article", "talk-message");
    if (message.id) card.dataset.messageId = message.id;
    const head = node("div", "talk-message-head");
    const messageOwner = isRoomOwner(message.user_id);
    head.append(node("strong", messageOwner ? "talk-owner-name" : "", message.display_name || "Unknown user"));
    if (messageOwner) appendOwnerBadge(head);
    if (message.user_id === user.id) head.append(node("span", "talk-you-label", "You"));
    head.append(node("time", "talk-muted", new Date(message.created_at).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})));
    card.append(head, node("p", messageOwner ? "talk-owner-message" : "", message.body));
    if (message.user_id !== user.id) {
      const actions = node("div", "talk-message-actions");
      const block = node("button", "talk-text-button", "Block");
      block.type = "button";
      block.addEventListener("click", async () => {
        if (!window.confirm("Block this user? Their messages will be hidden from you.")) return;
        const { error } = await client.from("user_blocks").insert({ blocker_id:user.id, blocked_id:message.user_id });
        status(error ? error.message : "User blocked.");
        if (!error) await loadMessages();
      });
      const report = node("button", "talk-text-button", "Report");
      report.type = "button";
      report.addEventListener("click", async () => {
        const reason = window.prompt("Report reason: spam, harassment, inappropriate_content, privacy, or other", "other");
        if (!reason) return;
        const allowed = ["spam","harassment","inappropriate_content","privacy","other"];
        if (!allowed.includes(reason.trim())) { status("Choose one of the listed report reasons.", true); return; }
        const details = window.prompt("Optional details (do not include personal information):", "") || null;
        const { error } = await client.from("user_reports").insert({
          reporter_id:user.id, reported_user_id:message.user_id, room_id:room.id,
          message_id:message.id, reason:reason.trim(), details
        });
        status(error ? error.message : "Report submitted.");
      });
      actions.append(block, report);
      card.append(actions);
    }
    return card;
  }

  async function loadMessages() {
    const { data, error } = await client.from("messages")
      .select("id,room_id,user_id,display_name,body,created_at")
      .eq("room_id", room.id).order("created_at", { ascending:true }).limit(window.settings && window.settings.performanceMode ? 40 : 100);
    if (error) { status(error.message, true); return; }
    const list = $("talk-messages");
    list.replaceChildren();
    for (const message of data || []) list.append(messageCard(message));
    list.scrollTop = list.scrollHeight;
  }

  async function loadMembers() {
    const { data: members, error } = await client.from("room_members").select("user_id")
      .eq("room_id", room.id);
    if (error) { status("Could not load room members: " + error.message, true); return; }

    const { data: muteRows, error: muteError } = await client.from("room_mutes")
      .select("user_id").eq("room_id", room.id);
    if (muteError) { status("Could not load room mute status: " + muteError.message, true); return; }

    mutedUsers.clear();
    for (const entry of muteRows || []) mutedUsers.add(entry.user_id);
    ownerMuted = mutedUsers.has(user.id);
    if (ownerMuted && screenStream) await stopScreenShare();
    if (ownerMuted && cameraStream) await stopCamera();
    updateRoomComposer();
    updateMicButton();

    const ids = (members || []).map(m => m.user_id);
    const output = $("talk-members");
    output.replaceChildren();
    if (!ids.length) {
      output.append(node("span", "talk-muted", "No members"));
      return;
    }

    const { data: people, error: peopleError } = await client.from("profiles")
      .select("id,display_name").in("id", ids);
    if (peopleError) {
      status("Could not load member usernames: " + peopleError.message, true);
      return;
    }
    const nameById = new Map((people || []).map(p => [p.id, p.display_name]));

    for (const memberId of ids) {
      const row = node("div", "talk-member-row");
      row.dataset.userId = memberId;
      const identity = node("div", "talk-member-identity");
      const memberName = nameById.get(memberId) || "Guest";
      const memberIsOwner = isRoomOwner(memberId);
      identity.append(node("strong", memberIsOwner ? "talk-owner-name" : "", memberName));
      if (memberIsOwner) appendOwnerBadge(identity);
      if (memberId === user.id) identity.append(node("span", "talk-muted", "You"));
      if (mutedUsers.has(memberId)) identity.append(node("span", "talk-muted-label", "MUTED"));
      row.append(identity);

      if (isRoomOwner(user.id) && memberId !== room.created_by) {
        const controls = node("div", "talk-member-controls");
        const muteButton = node("button", "talk-text-button", mutedUsers.has(memberId) ? "Unmute" : "Mute");
        muteButton.type = "button";
        muteButton.addEventListener("click", () => setRoomMemberMute(memberId, !mutedUsers.has(memberId)));
        const kickButton = node("button", "talk-text-button talk-danger", "Kick");
        kickButton.type = "button";
        kickButton.addEventListener("click", () => kickRoomMember(memberId));
        controls.append(muteButton, kickButton);
        row.append(controls);
      }
      output.append(row);
    }
  }

  async function setRoomMemberMute(memberId, shouldMute) {
    if (!room || !isRoomOwner(user.id) || memberId === room.created_by) return;
    try {
      const { error } = await client.rpc("set_room_member_mute", {
        p_room_id:room.id, p_user_id:memberId, p_muted:shouldMute
      });
      if (error) throw error;
      if (shouldMute) mutedUsers.add(memberId);
      else mutedUsers.delete(memberId);
      if (memberId === user.id) {
        ownerMuted = shouldMute;
        if (localStream) localStream.getAudioTracks().forEach(track => {
          track.enabled = !ownerMuted && !muted;
        });
        updateRoomComposer();
        updateMicButton();
      }
      const remoteAudio = remoteAudios.get(memberId);
      if (remoteAudio) remoteAudio.muted = shouldMute;
      await loadMembers();
      status(shouldMute ? "Member muted in this room." : "Member unmuted.");
    } catch (err) {
      status("Could not change member mute: " + String(err && err.message || err), true);
    }
  }

  async function kickRoomMember(memberId) {
    if (!room || !isRoomOwner(user.id) || memberId === room.created_by) return;
    const row = Array.from($("talk-members").querySelectorAll(".talk-member-row"))
      .find(item => item.dataset.userId === memberId);
    const label = row ? row.querySelector("strong")?.textContent || "this member" : "this member";
    if (!window.confirm("Kick " + label + " from this room? They can join again later if the room is open.")) return;
    try {
      const { error } = await client.rpc("kick_room_member", {
        p_room_id:room.id, p_user_id:memberId
      });
      if (error) throw error;
      removePeer(memberId);
      mutedUsers.delete(memberId);
      await loadMembers();
      status(label + " was kicked from the room.");
    } catch (err) {
      status("Could not kick member: " + String(err && err.message || err), true);
    }
  }

  async function deleteCurrentRoom() {
    if (!room || !isRoomOwner(user.id)) return;
    const roomToDelete = room;
    if (!window.confirm('Delete "' + roomToDelete.name + '"? This permanently removes the room, its messages, and its member list.')) return;
    try {
      const { error } = await client.rpc("delete_room", { p_room_id:roomToDelete.id });
      if (error) throw error;
      openRooms.delete(roomToDelete.id);
      await showRoomsTab();
      status("Room deleted.");
    } catch (err) {
      status("Could not delete room: " + String(err && err.message || err), true);
    }
  }

  async function handleRoomModeration({payload}) {
    if (!payload || !room || payload.room_id !== room.id) return;
    if (payload.action === "mute") {
      const targetId = payload.target_id;
      if (payload.muted) mutedUsers.add(targetId);
      else mutedUsers.delete(targetId);

      if (targetId === user.id) {
        ownerMuted = !!payload.muted;
        if (localStream) localStream.getAudioTracks().forEach(track => {
          track.enabled = !ownerMuted && !muted;
        });
        if (ownerMuted && screenStream) await stopScreenShare();
        if (ownerMuted && cameraStream) await stopCamera();
        updateRoomComposer();
        updateMicButton();
        status(ownerMuted ? "The room owner muted you and turned off your webcam or screen share." : "The room owner unmuted you.");
      } else {
        const audio = remoteAudios.get(targetId);
        if (audio) audio.muted = !!payload.muted;
      }
      renderVoiceMembers();
      await loadMembers();
      return;
    }

    if (payload.action === "kick") {
      removePeer(payload.target_id);
      if (payload.target_id === user.id) {
        openRooms.delete(room.id);
        await showRoomsTab();
        status("The room owner kicked you from this room.");
      } else {
        await loadMembers();
      }
      return;
    }

    if (payload.action === "delete-room") {
      const deletedId = payload.room_id;
      openRooms.delete(deletedId);
      await showRoomsTab();
      status("The room owner deleted this room.");
    }
  }

  function startRoomControlChannel(item) {
    if (controlChannel) client.removeChannel(controlChannel);
    controlReady = false;
    controlChannel = client.channel("room:" + item.id + ":control", {
      config:{ private:true }
    });
    controlChannel
      .on("broadcast", { event:"member-moderation" }, handleRoomModeration)
      .subscribe((state, error) => {
        if (state === "SUBSCRIBED") controlReady = true;
        else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
          controlReady = false;
          status("Room moderation updates could not connect: " + String(error && error.message || state), true);
        }
      });
  }

  async function openRoom(item) {
    await leaveVoice();
    if (messagesChannel) {
      await client.removeChannel(messagesChannel);
      messagesChannel = null;
    }
    if (controlChannel) {
      await client.removeChannel(controlChannel);
      controlChannel = null;
      controlReady = false;
    }
    ownerMuted = false;
    mutedUsers.clear();
    openRooms.set(item.id, item);
    room = item;
    renderRoomTabs();
    $("talk-room-title").textContent = item.name;
    $("talk-room-lock").textContent = item.is_public ? "Open" : "Password protected";
    show("talk-rooms-view", false);
    show("talk-room-view", true);
    await loadMessages();
    await loadMembers();
    updateRoomComposer();
    startRoomControlChannel(item);
    $("talk-delete-room").hidden = !isRoomOwner(user.id);
    // This project accepts private Realtime topics only. Keep chat scoped to
    // the room and authorize the topic through room_members in realtime.messages.
    messagesChannel = client.channel("room:" + item.id + ":chat", {
      config:{ private:true }
    })
      .on("postgres_changes", {
        event:"INSERT", schema:"public", table:"messages", filter:"room_id=eq." + item.id
      }, async () => { await loadMessages(); })
      .subscribe((state, error) => {
        if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
          status("Live chat could not connect: " + String(error && error.message || state), true);
        }
      });
    status("In " + item.name + ". Voice is off until you choose Join voice.");
  }

  async function sendMessage(event) {
    event.preventDefault();
    const input = $("talk-message-input");
    const body = input.value.trim();
    if (!body) return;
    if (!client || !user || !profile || !room) {
      status("Choose a username and join a room before sending a message.", true);
      return;
    }

    const button = $("talk-message-form").querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    status("Sending message…");
    try {
      const { data, error } = await client.from("messages").insert({
        room_id:room.id,
        user_id:user.id,
        display_name:profile.display_name,
        body
      }).select("id,room_id,user_id,display_name,body,created_at").single();

      if (error) throw error;
      if (!data) throw new Error("The server did not return the saved message.");

      input.value = "";
      const list = $("talk-messages");
      const alreadyShown = Array.from(list.children)
        .some(item => item.dataset.messageId === data.id);
      if (!alreadyShown) list.append(messageCard(data));
      list.scrollTop = list.scrollHeight;
      status("Message sent.");
    } catch (err) {
      status("Message not sent: " + String(err && err.message || err), true);
    } finally {
      if (button) button.disabled = ownerMuted;
      input.focus();
    }
  }

  // The one video slot each peer negotiates: the camera and a shared screen take
  // turns in it, so switching between them never needs a new offer/answer exchange.
  function videoSender(pc) {
    return pc.getTransceivers().find(item => item.receiver.track.kind === "video")?.sender;
  }

  function sendSignal(to, payload) {
    if (!voiceChannel) return;
    return voiceChannel.send({ type:"broadcast", event:"voice-signal", payload:Object.assign({
      from:user.id, to:to
    }, payload) });
  }

  async function makePeer(peerId, offerer) {
    if (voicePeers.has(peerId) || !localStream) return voicePeers.get(peerId);
    const pc = new RTCPeerConnection({
      iceServers:[{ urls:"stun:stun.l.google.com:19302" }]
    });
    voicePeers.set(peerId, pc);
    candidateQueues.set(peerId, []);
    for (const track of localStream.getTracks()) pc.addTrack(track, localStream);
    // Camera-only participants receive others' audio without opening their mic.
    if (!localStream.getAudioTracks().length)
      pc.addTransceiver("audio", { direction:"recvonly" });
    // Negotiate a video channel up front so camera toggles do not require a
    // second offer/answer exchange after participants are already connected.
    const videoTransceiver = pc.addTransceiver("video", { direction:"sendrecv" });
    const outgoingVideo = screenStream?.getVideoTracks()[0] || cameraStream?.getVideoTracks()[0];
    if (outgoingVideo) await videoTransceiver.sender.replaceTrack(outgoingVideo);
    // A peer that joins mid-share is told, or it would label the screen as a camera.
    if (screenStream) sendSignal(peerId, { screen:true });
    pc.onicecandidate = (event) => {
      if (event.candidate) sendSignal(peerId, { candidate:event.candidate });
    };
    pc.ontrack = (event) => {
      if (event.track.kind === "video") {
        let video = remoteVideos.get(peerId);
        if (!video) {
          const tile = node("div", "talk-video-tile");
          const label = node("span", "talk-video-label", remoteName(peerId) + (screenSharers.has(peerId) ? " · screen" : ""));
          video = document.createElement("video");
          video.autoplay = true;
          video.playsInline = true;
          video.muted = true;
          tile.hidden = event.track.muted;
          tile.append(video, label);
          $("talk-video-grid").append(tile);
          remoteVideos.set(peerId, video);
          event.track.addEventListener("unmute", () => { tile.hidden = false; });
          event.track.addEventListener("mute", () => { tile.hidden = true; });
          event.track.addEventListener("ended", () => { tile.remove(); remoteVideos.delete(peerId); }, { once:true });
        }
        video.srcObject = event.streams[0] || new MediaStream([event.track]);
        video.style.objectFit = screenSharers.has(peerId) ? "contain" : "";
        video.play().catch(() => {});
        return;
      }
      let audio = remoteAudios.get(peerId);
      if (!audio) {
        audio = document.createElement("audio");
        audio.autoplay = true;
        audio.playsInline = true;
        audio.className = "talk-remote-audio";
        $("talk-audio-host").append(audio);
        remoteAudios.set(peerId, audio);
      }
      audio.srcObject = event.streams[0];
      audio.muted = mutedUsers.has(peerId);
      audio.play().catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (["failed","closed","disconnected"].includes(pc.connectionState)) removePeer(peerId);
    };
    if (offerer) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal(peerId, { description:pc.localDescription });
    }
    return pc;
  }

  async function handleSignal(payload) {
    if (!payload || payload.to !== user.id || !voiceActive) return;
    const peerId = payload.from;
    // A screen flag can arrive before either side has a tile; remember it either way.
    if ("screen" in payload && !payload.description && !payload.candidate && !payload.leave) {
      setRemoteScreen(peerId, !!payload.screen);
      return;
    }
    try {
      const pc = await makePeer(peerId, false);
      if (payload.description) {
        await pc.setRemoteDescription(payload.description);
        const queue = candidateQueues.get(peerId) || [];
        for (const candidate of queue) await pc.addIceCandidate(candidate);
        candidateQueues.set(peerId, []);
        if (payload.description.type === "offer") {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal(peerId, { description:pc.localDescription });
        }
      } else if (payload.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(payload.candidate);
        else candidateQueues.get(peerId).push(payload.candidate);
      } else if (payload.leave) {
        removePeer(peerId);
      }
    } catch (err) {
      status("Voice connection issue: " + String(err && err.message || err), true);
    }
  }

  function remoteName(peerId) {
    const person = voicePeople().find(item => item.user_id === peerId);
    return person ? (person.display_name || "Guest") : "Participant";
  }

  function voicePeople() {
    if (!voiceChannel) return [];
    const state = voiceChannel.presenceState();
    return Object.values(state).flat().filter(p => p.user_id && p.user_id !== user.id);
  }

  function renderVoiceMembers() {
    const output = $("talk-voice-members");
    if (!output) return;
    output.replaceChildren();
    if (!voiceChannel || !voiceActive) {
      output.append(node("span", "talk-muted", "No one in voice"));
      return;
    }

    const uniquePeople = new Map();
    for (const person of Object.values(voiceChannel.presenceState()).flat()) {
      if (!person || !person.user_id || uniquePeople.has(person.user_id)) continue;
      uniquePeople.set(person.user_id, person.display_name || "Guest");
    }
    if (!uniquePeople.size) {
      output.append(node("span", "talk-muted", "No one in voice"));
      return;
    }
    for (const [id, name] of uniquePeople.entries()) {
      const member = node("span", "talk-voice-person");
      member.append(node("strong", isRoomOwner(id) ? "talk-owner-name" : "", name));
      if (isRoomOwner(id)) appendOwnerBadge(member);
      if (id === user.id) member.append(node("span", "talk-muted", "(you)"));
      if (mutedUsers.has(id)) member.append(node("span", "talk-muted-label", "MUTED"));
      output.append(member);
    }
  }

  async function syncVoicePeers() {
    if (!voiceActive || !localStream) return;
    renderVoiceMembers();
    for (const person of voicePeople()) {
      if (user.id < person.user_id && !voicePeers.has(person.user_id)) {
        try { await makePeer(person.user_id, true); } catch (err) {
          status("Could not start a voice connection: " + String(err && err.message || err), true);
        }
      }
    }
    $("talk-voice-status").textContent = "Voice connected · " + (voicePeers.size + 1) + " participant(s)";
  }

  // ---- Screen sharing -----------------------------------------------------------
  // One outgoing video slot per peer: sharing swaps the screen into it and stopping
  // replaces the track with null. Both are replaceTrack, so neither needs a new
  // offer/answer. A share turns the camera off when it starts, so the two are never
  // live at once and nothing keeps capturing behind a share.
  function setRemoteScreen(peerId, sharing) {
    if (sharing) screenSharers.add(peerId);
    else screenSharers.delete(peerId);
    const video = remoteVideos.get(peerId);
    if (!video) return;
    video.style.objectFit = sharing ? "contain" : "";
    const label = video.closest(".talk-video-tile")?.querySelector(".talk-video-label");
    if (label) label.textContent = remoteName(peerId) + (sharing ? " · screen" : "");
  }

  // One owner for the share controls: the button, its pressed state and the indicator
  // all follow screenStream, so a cancelled capture or a fast stop cannot leave the UI
  // claiming a share that is not happening.
  function renderShare() {
    const indicator = $("talk-screen-indicator");
    if (indicator) indicator.hidden = !screenStream;
    const button = $("talk-screen");
    if (!button) return;
    const sharing = !!screenStream;
    button.hidden = !voiceActive;
    button.disabled = ownerMuted;
    button.textContent = ownerMuted
      ? "Screen share unavailable (muted)"
      : (sharing ? "Stop sharing" : "Share screen");
    button.setAttribute("aria-pressed", String(sharing));
  }

  // Presence carries the share flag as well as the broadcast: a peer that joins
  // mid-share, or misses the one-off signal, still labels the tile correctly.
  function trackPresenceScreen() {
    if (!voiceChannel || !profile) return;
    voiceChannel.track({
      user_id:user.id, display_name:profile.display_name, screen:!!screenStream
    }).catch(() => {});
  }

  async function startScreenShare() {
    if (!voiceActive || !room) {
      status("Join the call first, then share your screen.", true);
      return false;
    }
    if (screenStream) return true;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      status("Screen sharing needs HTTPS and a browser that can capture a display.", true);
      return false;
    }
    // Every await below rechecks this, so a stop, a mute or a leave that lands in the
    // middle of a slow capture cannot be overwritten by a share that is already over.
    const seq = ++shareSeq;
    const roomId = room.id;
    const button = $("talk-screen");
    button.disabled = true;
    let captured = null;
    // Gives up on a start that lost its race; the stop path already cleaned up peers.
    const abandoned = () => {
      if (!captured) return false;
      if (screenStream === captured) void stopScreenShare();
      else captured.getTracks().forEach(track => track.stop());
      return false;
    };
    try {
      // Capture before turning anything off: denying or cancelling the picker must
      // leave the camera the participant already had exactly as it was.
      captured = await navigator.mediaDevices.getDisplayMedia({ video:true, audio:false });
      if (seq !== shareSeq) return abandoned();
      if (!voiceActive || !room || room.id !== roomId || ownerMuted) {
        captured.getTracks().forEach(track => track.stop());
        status("Screen sharing was not started because the room or call changed.", true);
        return false;
      }
      const track = captured.getVideoTracks()[0];
      if (!track) throw new Error("No screen track was provided.");
      // The capture exists, so the camera can go: one outgoing video at a time.
      if (cameraStream) await stopCamera();
      if (seq !== shareSeq) return abandoned();
      screenStream = captured;
      // The browser's own "Stop sharing" bar ends the track; follow it.
      track.addEventListener("ended", () => {
        if (screenStream === captured) stopScreenShare();
      }, { once:true });
      const preview = $("talk-local-video");
      preview.srcObject = captured;
      preview.style.objectFit = "contain";
      preview.hidden = false;
      await preview.play().catch(() => {});
      if (seq !== shareSeq) return abandoned();
      for (const pc of voicePeers.values()) {
        if (seq !== shareSeq) return abandoned();
        const sender = videoSender(pc);
        if (sender) await sender.replaceTrack(track).catch(() => {});
      }
      for (const peerId of voicePeers.keys()) sendSignal(peerId, { screen:true });
      trackPresenceScreen();
      status("Your screen is shared. Participants see it in place of your camera, which stays off until you turn it back on.");
      return true;
    } catch (err) {
      abandoned();
      status("Screen share unavailable: " + String(err && err.message || err), true);
      return false;
    } finally {
      renderShare();
    }
  }

  async function stopScreenShare() {
    const stream = screenStream;
    screenStream = null;
    // A start still waiting on the picker or on replaceTrack must not commit now.
    shareSeq += 1;
    if (stream) {
      // A new share can start while this one is being torn down; it owns the slot then.
      for (const pc of voicePeers.values()) {
        if (screenStream) break;
        const sender = videoSender(pc);
        if (sender) await sender.replaceTrack(null).catch(() => {});
      }
      stream.getTracks().forEach(track => track.stop());
      if (!screenStream) {
        for (const peerId of voicePeers.keys()) sendSignal(peerId, { screen:false });
        trackPresenceScreen();
        const preview = $("talk-local-video");
        if (preview) {
          preview.srcObject = null;
          preview.style.objectFit = "";
          preview.hidden = true;
        }
      }
    }
    renderShare();
  }

  async function startCamera() {
    if (!voiceActive || cameraStream || !room) return !!cameraStream;
    if (!navigator.mediaDevices?.getUserMedia) {
      status("Camera video needs a supported browser and camera permission.", true);
      return false;
    }
    const roomId = room.id;
    const button = $("talk-camera");
    button.disabled = true;
    let captured = null;
    try {
      // Camera capture happens ONLY after the visitor presses a camera button.
      // Audio is explicitly excluded from a video-only request.
      captured = await navigator.mediaDevices.getUserMedia({
        audio:false,
        video:{ width:{ ideal:640 }, height:{ ideal:360 }, frameRate:{ ideal:15, max:20 } }
      });
      if (!voiceActive || !room || room.id !== roomId || ownerMuted) {
        captured.getTracks().forEach(track => track.stop());
        status("Camera was not started because the room or call changed.", true);
        return false;
      }
      const track = captured.getVideoTracks()[0];
      if (!track) throw new Error("No camera track was provided.");
      // The camera takes the outgoing video slot back, but only now that the capture
      // exists: denying the camera must not cost the share that is running.
      if (screenStream) await stopScreenShare();
      cameraStream = captured;
      track.addEventListener("ended", () => {
        if (cameraStream === captured) stopCamera();
      }, { once:true });
      const preview = $("talk-local-video");
      preview.srcObject = cameraStream;
      preview.hidden = false;
      await preview.play().catch(() => {});
      for (const pc of voicePeers.values()) {
        const sender = videoSender(pc);
        if (sender) await sender.replaceTrack(track).catch(() => {});
      }
      button.textContent = "Turn camera off";
      button.setAttribute("aria-pressed", "true");
      $("talk-camera-indicator").hidden = false;
      status("Your webcam is on. Room participants can see your video.");
      return true;
    } catch (err) {
      if (captured) captured.getTracks().forEach(track => track.stop());
      cameraStream = null;
      const preview = $("talk-local-video");
      preview.srcObject = null;
      preview.hidden = true;
      $("talk-camera-indicator").hidden = true;
      button.setAttribute("aria-pressed", "false");
      status("Camera unavailable: " + String(err && err.message || err), true);
      return false;
    } finally {
      button.disabled = false;
    }
  }

  async function stopCamera() {
    const stream = cameraStream;
    cameraStream = null;
    if (stream) {
      for (const pc of voicePeers.values()) {
        const sender = videoSender(pc);
        if (sender) await sender.replaceTrack(null).catch(() => {});
      }
      stream.getTracks().forEach(item => item.stop());
    }
    const preview = $("talk-local-video");
    if (preview) { preview.pause(); preview.srcObject = null; preview.hidden = true; }
    $("talk-camera-indicator").hidden = true;
    const button = $("talk-camera");
    if (button) {
      button.textContent = "Turn camera on";
      button.setAttribute("aria-pressed", "false");
      button.disabled = false;
    }
  }

  async function joinVoice(cameraOnly = false) {
    if (voiceActive || !room) return;
    if (ownerMuted) {
      status("The room owner has muted you. You cannot join the call until they unmute you.", true);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      status("Calls need HTTPS and a browser that supports media permission.", true);
      return;
    }
    try {
      // A webcam-only call does not request or activate the microphone.
      localStream = cameraOnly
        ? new MediaStream()
        : await navigator.mediaDevices.getUserMedia({ audio:true, video:false });
      if (!room || ownerMuted) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
        return;
      }
      voiceActive = true;
      const voiceRoomId = room.id;
      voiceChannel = client.channel("room:" + voiceRoomId + ":voice", {
        config:{ private:true, presence:{ key:user.id } }
      });
      voiceChannel
        .on("broadcast", { event:"voice-signal" }, ({payload}) => handleSignal(payload))
        .on("presence", { event:"sync" }, () => {
          // Presence carries the share flag too, so a peer that missed the broadcast
          // (or joined mid-share) still gets the right tile.
          for (const person of voicePeople()) setRemoteScreen(person.user_id, !!person.screen);
          renderVoiceMembers();
          syncVoicePeers();
        });
      voiceChannel.subscribe(async (state, err) => {
        if (!room || room.id !== voiceRoomId || !voiceActive) return;
        if (state === "SUBSCRIBED") {
          await voiceChannel.track({ user_id:user.id, display_name:profile.display_name });
          renderVoiceMembers();
          $("talk-voice-status").textContent = cameraOnly
            ? "Camera-only call joined · microphone off"
            : "Voice joined · camera off until you enable it";
          $("talk-join-voice").hidden = true;
          $("talk-join-camera").hidden = true;
          $("talk-leave-voice").hidden = false;
          $("talk-camera").hidden = false;
          renderShare();
          updateMicButton();
          if (cameraOnly && !(await startCamera())) {
            await leaveVoice();
            return;
          }
          await syncVoicePeers();
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
          status("Call authorization failed. Check Realtime settings and room membership.", true);
          await leaveVoice();
        }
      });
    } catch (err) {
      await leaveVoice();
      status("Could not start call: " + String(err && err.message || err), true);
    }
  }

  function removePeer(peerId) {
    const pc = voicePeers.get(peerId);
    if (pc) { pc.ontrack = null; pc.close(); voicePeers.delete(peerId); }
    candidateQueues.delete(peerId);
    screenSharers.delete(peerId);
    const audio = remoteAudios.get(peerId);
    if (audio) { audio.pause(); audio.srcObject = null; audio.remove(); remoteAudios.delete(peerId); }
    const video = remoteVideos.get(peerId);
    if (video) { video.pause(); video.srcObject = null; video.closest(".talk-video-tile")?.remove(); remoteVideos.delete(peerId); }
  }

  async function leaveVoice() {
    await stopScreenShare();
    await stopCamera();
    voiceActive = false;
    if (voiceChannel) {
      for (const peerId of voicePeers.keys()) sendSignal(peerId, { leave:true });
      try { await voiceChannel.untrack(); } catch {}
      await client.removeChannel(voiceChannel);
      voiceChannel = null;
    }
    for (const peerId of Array.from(voicePeers.keys())) removePeer(peerId);
    if (localStream) localStream.getTracks().forEach(t => t.stop());
    localStream = null;
    muted = false;
    $("talk-join-voice").hidden = !room;
    $("talk-join-camera").hidden = !room;
    $("talk-leave-voice").hidden = true;
    $("talk-camera").hidden = true;
    // Keep the permanent local-preview element across multiple calls.
    // Removing it here would break camera toggles after the first hangup.
    $("talk-video-grid").querySelectorAll(".talk-video-tile:not(.talk-local-video-tile)")
      .forEach(tile => tile.remove());
    $("talk-mute").hidden = true;
    $("talk-mute").disabled = false;
    $("talk-mute").textContent = "Mute mic";
    $("talk-voice-status").textContent = "Voice and camera are off";
    updateRoomComposer();
    renderVoiceMembers();
  }

  window.addEventListener("seuss-site-access-change", async (event) => {
    if (event.detail && event.detail.state !== "active") {
      // A moderator's site-only pause also stops any active microphone stream.
      await leaveVoice();
    }
  });
  // Do not leave a camera feed running invisibly when someone changes tabs.
  // They must explicitly turn it back on when returning to Seuss Talk.
  window.addEventListener("dss-site-tab-activated", event => {
    if (event.detail?.type !== "talk" && screenStream) stopScreenShare();
    if (event.detail?.type !== "talk" && cameraStream) stopCamera();
  });
  window.addEventListener("seuss-talk-tab-open", async () => { await boot(); });
  window.addEventListener("seuss-talk-tab-close", async () => {
    if (room) await showRoomsTab();
    else await leaveVoice();
  });
  $("talk-close").addEventListener("click", () => {
    if (typeof window.switchAwayFromSeussTalk === "function") window.switchAwayFromSeussTalk();
  });
  $("talk-auth-form").addEventListener("submit", saveName);
  $("talk-create-form").addEventListener("submit", createRoom);
  $("talk-lock").addEventListener("change", () => { $("talk-room-password").hidden = !$("talk-lock").checked; });
  $("talk-refresh").addEventListener("click", listRooms);
  $("talk-rooms-tab").addEventListener("click", showRoomsTab);
  $("talk-room-tabs").addEventListener("click", async (event) => {
    const closeButton = event.target.closest("[data-close-room-tab]");
    if (closeButton) {
      await closeRoomTab(closeButton.dataset.closeRoomTab);
      return;
    }
    const tabButton = event.target.closest("[data-room-tab]");
    if (tabButton) {
      const item = openRooms.get(tabButton.dataset.roomTab);
      if (item) await openRoom(item);
    }
  });
  $("talk-back-rooms").addEventListener("click", showRoomsTab);
  $("talk-message-form").addEventListener("submit", sendMessage);
  $("talk-join-voice").addEventListener("click", () => joinVoice(false));
  $("talk-join-camera").addEventListener("click", () => joinVoice(true));
  $("talk-leave-voice").addEventListener("click", leaveVoice);
  $("talk-camera").addEventListener("click", () => cameraStream ? stopCamera() : startCamera());
  $("talk-screen").addEventListener("click", () => screenStream ? stopScreenShare() : startScreenShare());
  $("talk-mute").addEventListener("click", () => {
    if (!localStream || ownerMuted) return;
    muted = !muted;
    localStream.getAudioTracks().forEach(track => track.enabled = !muted && !ownerMuted);
    updateMicButton();
  });
  $("talk-delete-room").addEventListener("click", deleteCurrentRoom);
})();