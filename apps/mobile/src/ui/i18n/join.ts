import { label, phrase } from './contract';

export const join = {
  'join.declinedStatus': label('Request declined', '申請遭拒'),
  'join.invalidStatus': label('Invite no longer valid', '邀請已失效'),
  'join.choose': label('Choose again', '再選一次'),
  'join.approved': label('Approved', '已核准'),
  'join.waitingStatus': label('Waiting for approval', '等待核准'),
  'join.unsent': label('Not sent', '尚未送出'),
  'join.answered': label(
    'This request has already been answered.',
    '這項申請已經有人回覆了。',
  ),
  'join.approveError': label('Unable to Approve', '無法核准'),
  'join.declineError': label('Unable to Decline', '無法拒絕'),
  'join.addBack': label('Add Back', '加回成員'),
  'join.privileges': label(
    "They'll see this group's expenses and can add and change them.",
    '對方將能查看、新增及變更此群組的支出。',
  ),
  'join.approve': label('Approve', '核准'),
  'join.decline': label('Decline', '拒絕'),
  'join.requests': label('Requests', '申請'),
  'join.approving': label('Approving…', '正在核准…'),
  'join.declining': label('Declining…', '正在拒絕…'),
  'join.wantsNew': label(
    'Wants to join as a new member',
    '想以新成員的身分加入',
  ),
  'join.wantsFormer': label(
    'Wants to join as a member who left',
    '想以已退出的成員身分加入',
  ),
  'join.inviteLink': label('Invite with Link', '透過連結邀請'),
  'join.link': label('Invite link', '邀請連結'),
  'join.finishing': phrase(
    { group: 'text' },
    ({ group }) => `Joining “${group}”…`,
    ({ group }) => `正在加入「${group}」…`,
  ),
  'join.declined': label('Request Declined', '申請遭拒'),
  'join.invalid': label('Invite No Longer Valid', '邀請已失效'),
  'join.declinedBody': phrase(
    { group: 'text' },
    ({ group }) => `A member of “${group}” declined your request.`,
    ({ group }) => `「${group}」的成員拒絕了你的申請。`,
  ),
  'join.invalidBody': phrase(
    { group: 'text' },
    ({ group }) =>
      `The invite to “${group}” has expired or was turned off. Ask a member for a new link.`,
    ({ group }) => `「${group}」的邀請已過期或已停用。請向群組成員索取新連結。`,
  ),
  'join.loading': label('Loading invite…', '正在載入邀請…'),
  'join.sending': label('Sending request…', '正在送出申請…'),
  'join.waiting': label('Waiting for Approval', '等待核准'),
  'join.waitingBody': phrase(
    { group: 'text' },
    ({ group }) =>
      `You asked to join “${group}”. You'll join once a member approves. You can keep using the app while you wait.`,
    ({ group }) =>
      `你已申請加入「${group}」。成員核准後就會加入，等待期間可繼續使用應用程式。`,
  ),
  'join.unsentBody': label(
    "Your request hasn't been sent.",
    '你的申請尚未送出。',
  ),
  'join.cancel': label('Cancel Request', '取消申請'),
  'join.title': label('Join Group', '加入群組'),
  'join.welcome': label(
    'Welcome! Ask to join this group to track expenses together.',
    '歡迎！申請加入群組，一起記錄支出吧。',
  ),
  'join.connect': phrase(
    { group: 'text' },
    ({ group }) => `Connect to the internet to finish joining “${group}”.`,
    ({ group }) => `請連上網路以完成加入「${group}」。`,
  ),
  'join.update': phrase(
    { group: 'text' },
    ({ group }) => `Update the app to finish joining “${group}”.`,
    ({ group }) => `請更新應用程式以完成加入「${group}」。`,
  ),
  'join.unfinished': phrase(
    { group: 'text' },
    ({ group }) => `Unable to finish joining “${group}”. Try again later.`,
    ({ group }) => `無法完成加入「${group}」，請稍後再試。`,
  ),
  'join.inviteOffline': label(
    'Connect to the internet to invite people to this group.',
    '請連上網路後再邀請他人加入此群組。',
  ),
  'join.unshareable': label(
    "This group can't be shared from this phone.",
    '無法從這部手機分享此群組。',
  ),
  'join.existing': label(
    'Another member has already created an invite link. Its QR code appears here after this phone syncs.',
    '其他成員已建立邀請連結。這部手機同步後，這裡就會顯示邀請連結的 QR 碼。',
  ),
  'join.fullInvite': label(
    'A shared group can have up to 20 members. Remove members to invite people.',
    '共用群組最多可有 20 位成員。請先移除成員再邀請其他人。',
  ),
  'join.longNames': label(
    'The group and member names are too long to invite people. Shorten them and try again.',
    '群組和成員的名稱太長，無法邀請其他人。請縮短後再試一次。',
  ),
  'join.shareLimit': label(
    'This phone can share up to 5 groups in 24 hours. Try again later.',
    '這部手機在 24 小時內最多可分享 5 個群組，請稍後再試。',
  ),
  'join.unavailable': label(
    "New groups can't be shared right now. Try again later.",
    '目前無法分享新群組，請稍後再試。',
  ),
  'join.revokeError': label('Unable to Revoke Link', '無法撤銷連結'),
  'join.revokeTitle': label('Revoke Link?', '要撤銷連結嗎？'),
  'join.revokeWarning': label(
    "People who haven't joined yet won't be able to use this link.",
    '尚未加入的人將無法使用這個連結。',
  ),
  'join.revoke': label('Revoke', '撤銷'),
  'join.enlarge': label('Enlarge invite QR code', '放大邀請連結的 QR 碼'),
  'join.shrink': label('Shrink invite QR code', '縮小邀請連結的 QR 碼'),
  'join.actions': label('Invite actions', '邀請操作'),
  'join.copy': label('Copy Link', '複製連結'),
  'join.saveImage': label('Save Image', '儲存影像'),
  'join.allowPhotos': label(
    'Allow access to add photos to save the QR code.',
    '若要儲存 QR 碼，請允許應用程式加入照片。',
  ),
  'join.share': label('Share', '分享'),
  'join.introduction': phrase(
    { app: 'text', group: 'text' },
    ({ app, group }) =>
      `Welcome! Use ${app} to track expenses with “${group}”. Tap the link to ask to join.`,
    ({ app, group }) =>
      `歡迎！一起用 ${app} 記錄「${group}」的支出吧。點一下連結即可申請加入。`,
  ),
  'join.shareHint': label(
    'Anyone with this link can ask to join. A member has to approve each request.',
    '任何取得連結的人都能申請加入。每項申請都須經群組成員核准。',
  ),
  'join.revokeLink': label('Revoke Link', '撤銷連結'),
  'join.creating': label('Creating link…', '正在建立連結…'),
  'join.joined': label('Already joined', '已加入'),
  'join.unavailableChoice': label(
    'Choose again. Your earlier choice is no longer available.',
    '先前選擇的身分已無法使用，請重新選擇。',
  ),
  'join.yourName': label('Your name', '你的名稱'),
  'join.enterName': label('Enter your name', '輸入你的名稱'),
  'join.joinAs': label('Join as', '加入身分'),
  'join.newMember': label('New Member', '新成員'),
  'join.full': label(
    'This group is full. A shared group can have up to 20 members.',
    '這個群組已額滿。共用群組最多可有 20 位成員。',
  ),
  'join.joinExisting': label(
    'A shared group can have up to 20 members. You can join as one of the members above.',
    '共用群組最多可有 20 位成員。你可以選擇以上其中一位成員的身分加入。',
  ),
  'join.nobody': label(
    'No other member has joined this group from a phone, so no one can approve this request.',
    '沒有其他成員透過手機加入此群組，因此無人能核准這項申請。',
  ),
  'join.approvalNeeded': label(
    "You'll join once a member approves.",
    '成員核准後就會加入。',
  ),
  'join.send': label('Send Request', '送出申請'),
  // All that Android's header has room for.
  'join.sendWord': label('Send', '送出'),
  'join.badLink': label(
    "This invite link can't be used. Ask the person who sent it to send it again.",
    '無法使用這個邀請連結。請對方再傳送一次。',
  ),
  'join.offline': label(
    'Connect to the internet to join this group.',
    '請連上網路以加入此群組。',
  ),
  'join.newer': label(
    'Update the app to use this invite link.',
    '請更新應用程式以使用這個邀請連結。',
  ),
  'join.member': label(
    'This phone is already in this group.',
    '這部手機已加入此群組。',
  ),
  'join.tooMany': label(
    'Too many people are waiting to join this group. Try again later.',
    '等待加入此群組的人數過多，請稍後再試。',
  ),
  'join.sendError': label('Unable to Send Request', '無法送出申請'),
  'join.cancelError': label('Unable to Cancel Request', '無法取消申請'),
  'join.cancelTitle': label('Cancel Request?', '要取消申請嗎？'),
  'join.cancelWarning': label(
    "You'll need the invite link to ask again.",
    '再次申請時需要邀請連結。',
  ),
  'join.keepWaiting': label('Keep Waiting', '繼續等待'),
  'join.replacedTitle': label('Unable to Join Group', '無法加入群組'),
  'join.replacedByMove': phrase(
    { group: 'text' },
    ({ group }) =>
      `The data on this phone was replaced before this phone finished joining ${group}. To join, ask a member for a new link.`,
    ({ group }) =>
      `這部手機完成加入「${group}」之前，手機上的資料已被取代。如要加入，請向群組成員索取新連結。`,
  ),
  'join.replaced': phrase(
    { group: 'text' },
    ({ group }) =>
      `The data on this phone was replaced before this phone finished joining ${group}. To join, open the invite link again.`,
    ({ group }) =>
      `這部手機完成加入「${group}」之前，手機上的資料已被取代。如要加入，請再次開啟邀請連結。`,
  ),
  'join.replaceYours': label('Replace Your Copy?', '要取代你的副本嗎？'),
  'join.replaceCopy': label('Replace This Copy?', '要取代這份副本嗎？'),
  'join.requestsCount.one': label('1 person wants to join', '有 1 人想加入'),
  'join.requestsCount.other': phrase(
    { count: 'count' },
    ({ count }) => `${count} people want to join`,
    ({ count }) => `有 ${count} 人想加入`,
  ),
  'join.open': phrase(
    { group: 'text' },
    ({ group }) => `Open request to join ${group}`,
    ({ group }) => `開啟加入「${group}」的申請`,
  ),
  'join.former': label(
    "The member this request chose is no longer in this group. This request can't be approved.",
    '申請人選擇的成員已不在此群組中，無法核准這項申請。',
  ),
  'join.yours': phrase(
    { name: 'text' },
    ({ name }) =>
      `You're already in this group as ${name}. This request can't be approved.`,
    ({ name }) => `你在此群組中的身分已是「${name}」，無法核准這項申請。`,
  ),
  'join.already': phrase(
    { name: 'text' },
    ({ name }) =>
      `${name} has already joined from another phone. This request can't be approved.`,
    ({ name }) => `${name} 已從另一部手機加入，無法核准這項申請。`,
  ),
  'join.noPhone': phrase(
    { name: 'text' },
    ({ name }) =>
      `${name} hasn't joined from a phone, so there is nothing to take over. This request can't be approved.`,
    ({ name }) =>
      `${name} 尚未從手機加入，沒有可接替的成員身分，無法核准這項申請。`,
  ),
  'join.expired': label(
    "This invite is no longer valid. Ask them to request again with a new link. This request can't be approved.",
    '這份邀請已失效。請對方使用新連結重新申請。無法核准這項申請。',
  ),
  'join.overLimit': phrase(
    { count: 'count' },
    ({ count }) =>
      `A shared group can have up to ${count} ${count === 1 ? 'member' : 'members'}. This request can't be approved.`,
    ({ count }) => `共用群組最多可有 ${count} 位成員，無法核准這項申請。`,
  ),
  'join.nameTaken': phrase(
    { name: 'text' },
    ({ name }) =>
      `This group already has a member named ${name}. This request can't be approved.`,
    ({ name }) => `此群組已有名為「${name}」的成員，無法核准這項申請。`,
  ),
  'join.limit': phrase(
    { count: 'count' },
    ({ count }) =>
      `This group is full. A shared group can have up to ${count} ${count === 1 ? 'member' : 'members'}.`,
    ({ count }) => `這個群組已額滿。共用群組最多可有 ${count} 位成員。`,
  ),
  'join.catchingUp': phrase(
    { name: 'text' },
    ({ name }) =>
      `This phone is still catching up with this group, so it can't approve this request yet. If ${name}'s old phone is the only other phone in this group, remove ${name} from the group and send a new invite link. When they ask to join as a new member named ${name}, choose Add Back.`,
    ({ name }) =>
      `這部手機仍在更新此群組的資料，暫時無法核准申請。如果群組中除了這部手機以外只有 ${name} 的舊手機，請先從群組移除 ${name}，再傳送新的邀請連結。等對方以「${name}」的名稱申請成為新成員時，請選擇「加回成員」。`,
  ),
  'join.addBackTitle': phrase(
    { name: 'text' },
    ({ name }) => `Add ${name} Back?`,
    ({ name }) => `要將 ${name} 加回群組嗎？`,
  ),
  'join.addBackWarning': phrase(
    { name: 'text' },
    ({ name }) =>
      `${name} was in this group before. Adding them back reconnects their past payments and shares.`,
    ({ name }) =>
      `${name} 曾經是這個群組的成員。加回後會重新連結過去的付款與分攤紀錄。`,
  ),
  'join.takeover': phrase(
    { requester: 'text', name: 'text' },
    ({ requester, name }) =>
      `${requester} wants to take over ${name}. ${name}'s current phone will lose access to this group right away.`,
    ({ requester, name }) =>
      `${requester} 想接替 ${name} 的成員身分。${name} 目前的手機將立即失去此群組的存取權。`,
  ),
  'join.wantsTakeover': phrase(
    { name: 'text' },
    ({ name }) => `Wants to take over ${name}`,
    ({ name }) => `想接替 ${name} 的成員身分`,
  ),
  'join.wantsJoin': phrase(
    { name: 'text' },
    ({ name }) => `Wants to join as ${name}`,
    ({ name }) => `想以 ${name} 的身分加入`,
  ),
  'join.alreadyJoined': phrase(
    { name: 'text' },
    ({ name }) => `${name}, Already joined`,
    ({ name }) => `${name}，已加入`,
  ),
  'join.takeoverWarning': phrase(
    { name: 'text' },
    ({ name }) =>
      `Another member of this group has to approve your request. When they do, ${name}'s current phone will lose access to this group right away.`,
    ({ name }) =>
      `你的申請需要由此群組的其他成員核准。核准後，${name} 目前的手機將立即失去此群組的存取權。`,
  ),
  'join.expires': phrase(
    { date: 'text' },
    ({ date }) => `Expires ${date}`,
    ({ date }) => `${date} 到期`,
  ),
  'join.replaceWarning': phrase(
    { name: 'text' },
    ({ name }) =>
      `This phone has its own copy of ${name}. If your request is approved, the group's version replaces it, and anything changed only in your copy will be lost. To keep it, export your data first.`,
    ({ name }) =>
      `這部手機上有一份「${name}」的副本。申請核准後，群組的版本將取代這份副本，只在副本上做的變更都會遺失。如要保留，請先匯出資料。`,
  ),
  'join.replaceUnsent': phrase(
    { count: 'count' },
    ({ count }) =>
      `If your request is approved, the group's version replaces the read-only copy on this phone. ${count} ${count === 1 ? 'change' : 'changes'} made on this phone ${count === 1 ? 'was' : 'were'} never sent to the group and will be lost.`,
    ({ count }) =>
      `申請核准後，群組的版本將取代這部手機上的唯讀副本。這部手機上有 ${count} 項變更從未送到群組，將會遺失。`,
  ),
};
