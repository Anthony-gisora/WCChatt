
"use client";

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { 
  useUser, 
  useAuth, 
  useFirestore, 
  useMemoFirebase, 
  useCollection, 
  updateDocumentNonBlocking,
  deleteDocumentNonBlocking,
  setDocumentNonBlocking,
  errorEmitter, 
  FirestorePermissionError 
} from '@/firebase';
import { collection, query, orderBy, limit, doc, serverTimestamp, addDoc, where } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { LogOut, MessageSquare, Bell, Search, Home, User as UserIcon, Plus, Filter, X, ArrowLeft, Send, Check, Trash2, Star } from 'lucide-react';
import { MessageBubble } from '@/components/chat/message-bubble';
import { MessageInput } from '@/components/chat/message-input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type View = 'feed' | 'chat-list' | 'direct-chat' | 'notifications';

export default function ChatPage() {
  const { user, isUserLoading: loading } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [activeView, setActiveView] = useState<View>('feed');
  const [selectedChatUser, setSelectedChatUser] = useState<any>(null);
  const [dmText, setDmText] = useState('');

  // Fetch updates (global messages)
  const messagesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'messages'),
      orderBy('timestamp', 'desc'),
      limit(50)
    );
  }, [firestore]);

  // Fetch all registered community members
  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'users'), 
      orderBy('updatedAt', 'desc'), 
      limit(100)
    );
  }, [firestore]);

  // Fetch friendships (used for Chat List and interactions)
  const friendshipsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(
      collection(firestore, 'friendships'),
      where('uids', 'array-contains', user.uid)
    );
  }, [firestore, user]);

  // Fetch notifications
  const notificationsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(
      collection(firestore, 'users', user.uid, 'notifications'),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
  }, [firestore, user]);

  const { data: messagesData } = useCollection(messagesQuery);
  const { data: usersData } = useCollection(usersQuery);
  const { data: friendshipsData } = useCollection(friendshipsQuery);
  const { data: notificationsData } = useCollection(notificationsQuery);
  
  const messages = messagesData || [];
  const users = usersData || [];
  const friendships = friendshipsData || [];
  const notifications = notificationsData || [];

  // Set of all UIDs the user has any friendship record with (pending or accepted)
  const anyFriendshipUids = useMemo(() => {
    if (!user) return new Set<string>();
    const ids = new Set<string>();
    friendships.forEach(f => {
      const otherId = f.uids.find((id: string) => id !== user.uid);
      if (otherId) ids.add(otherId);
    });
    return ids;
  }, [friendships, user]);

  // List of all members for the "Stories" section (everyone except the current user)
  const communityForStories = useMemo(() => {
    if (!user || !users) return [];
    return users.filter(u => u.id !== user.uid);
  }, [users, user]);

  // Users to display in the Chat List (anyone you have a relationship with)
  const chatListUsers = useMemo(() => {
    if (!user || !users || !anyFriendshipUids) return [];
    const list = users.filter(u => anyFriendshipUids.has(u.id));
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(u => u.displayName?.toLowerCase().includes(q));
  }, [users, user, searchQuery, anyFriendshipUids]);

  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const q = searchQuery.toLowerCase();
    return messages.filter(msg => 
      (msg.text?.toLowerCase().includes(q)) || 
      (msg.senderName?.toLowerCase().includes(q))
    );
  }, [messages, searchQuery]);

  const getChatId = (uid1: string, uid2: string) => {
    return [uid1, uid2].sort().join('_');
  };

  const activeChatId = useMemo(() => {
    if (!user || !selectedChatUser) return null;
    return getChatId(user.uid, selectedChatUser.id);
  }, [user, selectedChatUser]);

  const dmQuery = useMemoFirebase(() => {
    if (!firestore || !activeChatId) return null;
    return query(
      collection(firestore, 'chats', activeChatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
  }, [firestore, activeChatId]);

  const { data: dmData } = useCollection(dmQuery);
  const dmList = dmData || [];

  const handleSendDM = () => {
    if (!user || !firestore || !activeChatId || !dmText.trim()) return;
    const msgData = {
      text: dmText.trim(),
      senderId: user.uid,
      senderName: user.displayName || 'Anonymous',
      createdAt: serverTimestamp(),
      chatId: activeChatId
    };
    addDoc(collection(firestore, 'chats', activeChatId, 'messages'), msgData).catch(async () => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: `chats/${activeChatId}/messages`,
        operation: 'create',
        requestResourceData: msgData,
      }));
    });
    setDmText('');
  };

  const handleStartChat = (targetUser: any) => {
    if (!user || !firestore) return;
    // Create friendship record to ensure they appear in the chat list
    const friendshipId = [user.uid, targetUser.id].sort().join('_');
    const friendshipRef = doc(firestore, 'friendships', friendshipId);
    
    setDocumentNonBlocking(friendshipRef, {
      uids: [user.uid, targetUser.id],
      status: 'accepted',
      createdAt: serverTimestamp()
    }, { merge: true });

    setSelectedChatUser(targetUser);
    setActiveView('direct-chat');
  };

  const handleAcceptFriend = (notif: any) => {
    if (!user || !firestore) return;
    const friendshipId = [user.uid, notif.fromId].sort().join('_');
    const friendshipRef = doc(firestore, 'friendships', friendshipId);
    setDocumentNonBlocking(friendshipRef, {
      uids: [user.uid, notif.fromId],
      status: 'accepted',
      createdAt: serverTimestamp()
    }, { merge: true });
    deleteDocumentNonBlocking(doc(firestore, 'users', user.uid, 'notifications', notif.id));
  };

  const handleAcceptSpecial = (notif: any) => {
    if (!user || !firestore || !notif.messageId || !notif.requestId) return;
    const requestRef = doc(firestore, 'messages', notif.messageId, 'specialRequests', notif.requestId);
    updateDocumentNonBlocking(requestRef, { status: 'accepted' });
    deleteDocumentNonBlocking(doc(firestore, 'users', user.uid, 'notifications', notif.id));
  };

  const handleChatDirectFromFeed = (userId: string) => {
    const targetUser = users.find(u => u.id === userId);
    if (targetUser) {
      handleStartChat(targetUser);
    }
  };

  const resetToHome = () => {
    setActiveView('feed');
    setIsSearching(false);
    setSearchQuery('');
    setSelectedChatUser(null);
  };

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  if (loading || !user) return null;

  const renderNotifications = () => (
    <div className="flex flex-col h-full bg-background animate-in fade-in slide-in-from-right-4">
      <header className="h-20 border-b flex items-center px-6 sticky top-0 bg-background z-10">
        <Button variant="ghost" size="icon" className="rounded-full mr-4 cursor-pointer" onClick={() => setActiveView('feed')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h2 className="text-xl font-bold font-headline text-foreground">Notifications</h2>
      </header>
      <ScrollArea className="flex-1 p-6">
        <div className="space-y-4 max-w-xl mx-auto">
          {notifications.length === 0 ? (
            <div className="py-32 text-center opacity-40">
              <Bell className="h-12 w-12 mx-auto mb-4" />
              <p className="text-sm">No new notifications.</p>
            </div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="bg-card p-5 rounded-3xl border border-border/40 shadow-sm flex items-start gap-4 animate-in zoom-in-95 duration-300">
                <Avatar className="h-10 w-10 ring-2 ring-primary/5 cursor-pointer">
                  <AvatarImage src={`https://picsum.photos/seed/${n.fromId}/100/100`} />
                  <AvatarFallback>{n.fromName?.[0]}</AvatarFallback>
                </Avatar>
                <div className="flex-1 space-y-3">
                  <p className="text-sm leading-tight text-foreground">
                    <span className="font-bold">{n.fromName}</span> {n.type === 'friend_request' ? 'wants to be your friend.' : 'sent a special message request.'}
                  </p>
                  {n.text && <p className="text-xs text-muted-foreground bg-muted/30 p-2 rounded-xl italic">"{n.text}"</p>}
                  <div className="flex gap-2">
                    <Button size="sm" className="rounded-full h-8 px-4 font-bold cursor-pointer" onClick={() => n.type === 'friend_request' ? handleAcceptFriend(n) : handleAcceptSpecial(n)}>
                      Accept
                    </Button>
                    <Button variant="ghost" size="sm" className="rounded-full h-8 px-4 text-destructive cursor-pointer hover:bg-destructive/5" onClick={() => deleteDocumentNonBlocking(doc(firestore, 'users', user.uid, 'notifications', n.id))}>
                      Dismiss
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {activeView === 'direct-chat' && selectedChatUser ? (
        <div className="flex flex-col h-screen bg-background">
          <header className="h-20 bg-background/80 backdrop-blur-md px-4 flex items-center justify-between sticky top-0 z-50 border-b border-border/40">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" className="rounded-full cursor-pointer" onClick={() => setActiveView('chat-list')}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <Avatar className="h-10 w-10 ring-2 ring-primary/10 cursor-pointer">
                <AvatarImage src={selectedChatUser.profilePictureUrl || `https://picsum.photos/seed/${selectedChatUser.id}/100/100`} />
                <AvatarFallback>{selectedChatUser.displayName?.[0]}</AvatarFallback>
              </Avatar>
              <div>
                <h2 className="text-sm font-bold tracking-tight text-foreground">{selectedChatUser.displayName}</h2>
                <p className="text-[10px] text-primary font-bold uppercase tracking-widest">Direct Message</p>
              </div>
            </div>
          </header>
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-4">
              {dmList.map((msg) => (
                <div key={msg.id} className={cn("flex flex-col max-w-[80%] animate-in slide-in-from-bottom-2", msg.senderId === user.uid ? "ml-auto items-end" : "mr-auto items-start")}>
                  <div className={cn("p-3 rounded-2xl text-sm shadow-sm", msg.senderId === user.uid ? "bg-primary text-primary-foreground rounded-tr-none" : "bg-muted text-foreground rounded-tl-none")}>
                    {msg.text}
                  </div>
                  <span className="text-[9px] text-muted-foreground mt-1 px-1">
                    {msg.createdAt?.toDate ? format(msg.createdAt.toDate(), 'h:mm a') : 'Sending...'}
                  </span>
                </div>
              ))}
            </div>
          </ScrollArea>
          <div className="p-4 bg-background border-t border-border/40 pb-8">
            <div className="flex gap-2 max-w-2xl mx-auto">
              <Input placeholder="Type a message..." className="rounded-2xl bg-muted/50 border-none h-12" value={dmText} onChange={(e) => setDmText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSendDM()} />
              <Button size="icon" className="rounded-full h-12 w-12 shrink-0 shadow-lg shadow-primary/20 cursor-pointer" disabled={!dmText.trim()} onClick={handleSendDM}>
                <Send className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </div>
      ) : activeView === 'notifications' ? (
        renderNotifications()
      ) : (
        <div className="min-h-screen flex flex-col bg-background pb-20">
          <header className="h-20 bg-background/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-50 border-b border-border/40">
            {!isSearching ? (
              <>
                <div className="flex items-center gap-3 cursor-pointer group" onClick={resetToHome}>
                  <div className="p-2 bg-primary rounded-xl shadow-lg shadow-primary/20 group-hover:scale-105 transition-transform">
                    <MessageSquare className="h-6 w-6 text-primary-foreground" />
                  </div>
                  <div>
                    <h1 className="text-xl font-extrabold font-headline text-primary tracking-tight">WCChatt</h1>
                    <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">
                      {activeView === 'feed' ? 'Updates Feed' : 'Conversations'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted cursor-pointer" onClick={() => setIsSearching(true)}>
                    <Search className="h-5 w-5" />
                  </Button>
                  <div className="relative">
                    <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted cursor-pointer" onClick={() => setActiveView('notifications')}>
                      <Bell className="h-5 w-5" />
                      {notifications.length > 0 && <span className="absolute top-1 right-1 h-3 w-3 bg-destructive rounded-full border-2 border-background" />}
                    </Button>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => auth.signOut()} className="rounded-full text-destructive hover:bg-destructive/10 cursor-pointer">
                    <LogOut className="h-5 w-5" />
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center gap-4">
                <Input autoFocus placeholder="Search updates or members..." className="w-full h-11 bg-muted/50 border-none rounded-2xl" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                <Button variant="ghost" size="icon" className="cursor-pointer" onClick={() => { setIsSearching(false); setSearchQuery(''); }}>
                  <X className="h-5 w-5" />
                </Button>
              </div>
            )}
          </header>

          <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-8">
            {activeView === 'feed' ? (
              <>
                {!searchQuery && (
                  <section className="mb-10">
                    <div className="flex items-center justify-between mb-5 px-2">
                      <h2 className="text-lg font-bold font-headline text-foreground uppercase tracking-widest text-[11px]">Stories</h2>
                      <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                        {communityForStories.length} Members
                      </span>
                    </div>
                    <ScrollArea className="w-full whitespace-nowrap">
                      <div className="flex gap-5 pb-4 px-2">
                        {communityForStories.length === 0 ? (
                          <div className="text-[10px] text-muted-foreground italic px-2">No members found.</div>
                        ) : (
                          communityForStories.map((u) => (
                            <div key={u.id} className="flex flex-col items-center gap-2 group cursor-pointer" onClick={() => handleStartChat(u)}>
                              <div className="p-[3px] rounded-full bg-gradient-to-tr from-accent to-primary">
                                <Avatar className="h-16 w-16 ring-2 ring-background transition-all group-hover:scale-105 shadow-sm">
                                  <AvatarImage src={u.profilePictureUrl || `https://picsum.photos/seed/${u.id}/100/100`} />
                                  <AvatarFallback className="bg-primary/10 text-primary font-bold">{u.displayName?.[0]?.toUpperCase()}</AvatarFallback>
                                </Avatar>
                              </div>
                              <span className="text-[10px] font-bold truncate w-20 text-center text-foreground/80">{u.displayName?.split(' ')[0]}</span>
                            </div>
                          ))
                        )}
                      </div>
                      <ScrollBar orientation="horizontal" className="hidden" />
                    </ScrollArea>
                  </section>
                )}
                <section className="px-2">
                  <div className="flex items-center justify-between mb-8">
                    <h2 className="text-2xl font-black font-headline tracking-tighter text-foreground">Updates</h2>
                    <Button variant="outline" size="sm" className="rounded-full gap-2 h-9 px-4 cursor-pointer hover:bg-muted">
                      <Filter className="h-3.5 w-3.5" />
                      <span className="text-xs font-bold uppercase tracking-wider">Latest</span>
                    </Button>
                  </div>
                  <div className="space-y-8">
                    {filteredMessages.length === 0 ? (
                      <div className="py-20 text-center opacity-30">
                        <MessageSquare className="h-12 w-12 mx-auto mb-4" />
                        <p className="text-sm font-medium">No updates found.</p>
                      </div>
                    ) : (
                      filteredMessages.map((msg) => (
                        <MessageBubble 
                          key={msg.id} 
                          message={msg} 
                          isOwn={msg.senderId === user.uid} 
                          isFriend={anyFriendshipUids.has(msg.senderId)}
                          onChatDirect={() => handleChatDirectFromFeed(msg.senderId)}
                        />
                      ))
                    )}
                  </div>
                </section>
              </>
            ) : (
              <section className="px-2">
                <h2 className="text-3xl font-black font-headline tracking-tighter mb-8 text-foreground">Chat List</h2>
                <div className="space-y-4">
                  {chatListUsers.length === 0 ? (
                    <div className="py-32 text-center opacity-40">
                      <UserIcon className="h-12 w-12 mx-auto mb-4" />
                      <p className="text-sm">No active chats or friends yet.</p>
                      <Button variant="link" className="mt-2 text-primary cursor-pointer" onClick={() => setActiveView('feed')}>Browse community to start chatting</Button>
                    </div>
                  ) : (
                    chatListUsers.map((u) => (
                      <div key={u.id} className="bg-card p-4 rounded-3xl border border-border/40 flex items-center justify-between hover:shadow-md transition-all cursor-pointer group animate-in slide-in-from-right-4 duration-300" onClick={() => { setSelectedChatUser(u); setActiveView('direct-chat'); }}>
                        <div className="flex items-center gap-4">
                          <Avatar className="h-12 w-12 group-hover:scale-105 transition-transform">
                            <AvatarImage src={u.profilePictureUrl || `https://picsum.photos/seed/${u.id}/100/100`} />
                            <AvatarFallback>{u.displayName?.[0]}</AvatarFallback>
                          </Avatar>
                          <h3 className="font-bold group-hover:text-primary transition-colors text-foreground">{u.displayName}</h3>
                        </div>
                        <Button variant="ghost" size="icon" className="rounded-full bg-primary/5 text-primary cursor-pointer group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                          <MessageSquare className="h-5 w-5" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </section>
            )}
          </main>

          <nav className="fixed bottom-0 left-0 right-0 h-20 bg-background/95 border-t border-border/40 backdrop-blur-xl flex items-center justify-around z-50 px-8 pb-4">
            <Button variant="ghost" size="icon" className={cn("rounded-full h-12 w-12 cursor-pointer transition-transform active:scale-90", activeView === 'feed' ? "text-primary" : "text-muted-foreground")} onClick={() => setActiveView('feed')}>
              <Home className="h-7 w-7" />
            </Button>
            <Button variant="ghost" size="icon" className={cn("rounded-full h-12 w-12 cursor-pointer transition-transform active:scale-90", activeView === 'chat-list' ? "text-primary" : "text-muted-foreground")} onClick={() => setActiveView('chat-list')}>
              <MessageSquare className="h-7 w-7" />
            </Button>
            <div className="relative -top-10 scale-110">
              <MessageInput />
            </div>
            <Button variant="ghost" size="icon" className={cn("rounded-full h-12 w-12 cursor-pointer transition-transform active:scale-90", activeView === 'notifications' ? "text-primary" : "text-muted-foreground")} onClick={() => setActiveView('notifications')}>
              <Bell className="h-7 w-7" />
              {notifications.length > 0 && <span className="absolute top-1 right-1 h-2 w-2 bg-destructive rounded-full" />}
            </Button>
            <Button variant="ghost" size="icon" className="rounded-full h-10 w-10 overflow-hidden ring-2 ring-primary/20 cursor-pointer hover:ring-primary transition-all" onClick={() => setActiveView('notifications')}>
              <Avatar className="h-full w-full">
                <AvatarImage src={user.photoURL || `https://picsum.photos/seed/${user.uid}/100/100`} />
                <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
              </Avatar>
            </Button>
          </nav>
        </div>
      )}
    </div>
  );
}
