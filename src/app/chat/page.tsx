
"use client";

import { useEffect, useState, useMemo, useRef } from 'react';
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
import { LogOut, MessageSquare, Bell, Search, Home, User as UserIcon, Plus, Filter, X, ArrowLeft, Send, Star } from 'lucide-react';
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
  const scrollRef = useRef<HTMLDivElement>(null);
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

  // Fetch all community members
  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'users'), 
      limit(100)
    );
  }, [firestore]);

  // Fetch all friendships involving the current user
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

  // UIDs of users who have an ACCEPTED friendship
  const anyFriendshipUids = useMemo(() => {
    if (!user) return new Set<string>();
    const ids = new Set<string>();
    friendships.forEach(f => {
      if (f.status === 'accepted') {
        const otherId = f.uids.find((id: string) => id !== user.uid);
        if (otherId) ids.add(otherId);
      }
    });
    return ids;
  }, [friendships, user]);

  // Track ALL connections (pending or accepted) to manage "Add Friend" visibility
  const allConnectionUids = useMemo(() => {
    if (!user) return new Set<string>();
    const ids = new Set<string>();
    friendships.forEach(f => {
      const otherId = f.uids.find((id: string) => id !== user.uid);
      if (otherId) ids.add(otherId);
    });
    return ids;
  }, [friendships, user]);

  const communityForStories = useMemo(() => {
    if (!user || !users) return [];
    return users.filter(u => u.id !== user.uid);
  }, [users, user]);

  const chatListUsers = useMemo(() => {
    if (!user || !users) return [];
    // Display users who are friends (accepted friendship)
    const list = users.filter(u => anyFriendshipUids.has(u.id));
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(u => u.displayName?.toLowerCase().includes(q));
  }, [users, searchQuery, anyFriendshipUids]);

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

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [dmList]);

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
    // Ensure they can see each other in chat list by setting a friendship/contact record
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
      <ScrollArea className="flex-1 p-4 md:p-6">
        <div className="space-y-4 max-w-xl mx-auto">
          {notifications.length === 0 ? (
            <div className="py-32 text-center opacity-40">
              <Bell className="h-12 w-12 mx-auto mb-4" />
              <p className="text-sm">No new notifications.</p>
            </div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="bg-card p-4 md:p-5 rounded-3xl border border-border/40 shadow-sm flex items-start gap-4 animate-in zoom-in-95 duration-300">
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
                    <Button size="sm" className="rounded-full h-8 px-4 font-bold cursor-pointer" onClick={() => {
                      if (n.type === 'friend_request') {
                        const friendshipId = [user.uid, n.fromId].sort().join('_');
                        setDocumentNonBlocking(doc(firestore, 'friendships', friendshipId), { uids: [user.uid, n.fromId], status: 'accepted', createdAt: serverTimestamp() }, { merge: true });
                      } else {
                        updateDocumentNonBlocking(doc(firestore, 'messages', n.messageId, 'specialRequests', n.requestId), { status: 'accepted' });
                      }
                      deleteDocumentNonBlocking(doc(firestore, 'users', user.uid, 'notifications', n.id));
                    }}>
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
    <div className="min-h-screen flex flex-col bg-background selection:bg-primary/20">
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
              <div className="overflow-hidden">
                <h2 className="text-sm font-bold tracking-tight text-foreground truncate">{selectedChatUser.displayName}</h2>
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 bg-green-500 rounded-full animate-pulse" />
                  <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">Active Now</p>
                </div>
              </div>
            </div>
          </header>
          <ScrollArea className="flex-1 px-4 py-6">
            <div className="max-w-3xl mx-auto space-y-6">
              {dmList.map((msg, idx) => (
                <div key={msg.id} className={cn("flex flex-col max-w-[85%] md:max-w-[70%] animate-in slide-in-from-bottom-2 duration-300", msg.senderId === user.uid ? "ml-auto items-end" : "mr-auto items-start")}>
                  <div className={cn("p-4 rounded-3xl text-sm shadow-sm leading-relaxed", msg.senderId === user.uid ? "bg-primary text-primary-foreground rounded-tr-none" : "bg-card border border-border/40 text-foreground rounded-tl-none")}>
                    {msg.text}
                  </div>
                  <span className="text-[9px] text-muted-foreground mt-2 px-1 font-medium">
                    {msg.createdAt?.toDate ? format(msg.createdAt.toDate(), 'h:mm a') : 'Sending...'}
                  </span>
                  {idx === dmList.length - 1 && <div ref={scrollRef} />}
                </div>
              ))}
            </div>
          </ScrollArea>
          <div className="p-4 md:p-6 bg-background border-t border-border/40">
            <div className="flex gap-2 max-w-3xl mx-auto items-center">
              <Input 
                placeholder="Write a message..." 
                className="rounded-[1.5rem] bg-muted/40 border-none h-14 md:h-16 px-6 text-base focus-visible:ring-primary/20" 
                value={dmText} 
                onChange={(e) => setDmText(e.target.value)} 
                onKeyDown={(e) => e.key === 'Enter' && handleSendDM()} 
              />
              <Button size="icon" className="rounded-full h-14 w-14 md:h-16 md:w-16 shrink-0 shadow-xl shadow-primary/30 cursor-pointer active:scale-90 transition-transform" disabled={!dmText.trim()} onClick={handleSendDM}>
                <Send className="h-6 w-6" />
              </Button>
            </div>
          </div>
        </div>
      ) : activeView === 'notifications' ? (
        renderNotifications()
      ) : (
        <div className="min-h-screen flex flex-col bg-background pb-20">
          <header className="h-20 bg-background/80 backdrop-blur-md px-4 md:px-8 flex items-center justify-between sticky top-0 z-50 border-b border-border/40">
            {!isSearching ? (
              <>
                <div className="flex items-center gap-3 cursor-pointer group" onClick={resetToHome}>
                  <div className="p-2 bg-primary rounded-xl shadow-lg shadow-primary/20 group-hover:scale-110 transition-transform">
                    <MessageSquare className="h-6 w-6 text-primary-foreground" />
                  </div>
                  <div>
                    <h1 className="text-xl md:text-2xl font-black font-headline text-primary tracking-tighter">WCChatt</h1>
                    <p className="hidden md:block text-[10px] text-muted-foreground font-bold uppercase tracking-[0.2em] -mt-1">
                      {activeView === 'feed' ? 'COMMUNITY FEED' : 'MY MESSAGES'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 md:gap-3">
                  <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted cursor-pointer h-11 w-11" onClick={() => setIsSearching(true)}>
                    <Search className="h-5 w-5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted cursor-pointer h-11 w-11 relative" onClick={() => setActiveView('notifications')}>
                    <Bell className="h-5 w-5" />
                    {notifications.length > 0 && <span className="absolute top-2 right-2 h-2.5 w-2.5 bg-destructive rounded-full border-2 border-background" />}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => auth.signOut()} className="rounded-full text-destructive hover:bg-destructive/10 cursor-pointer h-11 w-11">
                    <LogOut className="h-5 w-5" />
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center gap-4 animate-in slide-in-from-top-4 duration-300">
                <Input autoFocus placeholder="Search people or updates..." className="w-full h-12 bg-muted/60 border-none rounded-2xl px-6 text-base" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                <Button variant="ghost" size="icon" className="cursor-pointer h-12 w-12" onClick={() => { setIsSearching(false); setSearchQuery(''); }}>
                  <X className="h-6 w-6" />
                </Button>
              </div>
            )}
          </header>

          <main className="flex-1 max-w-2xl w-full mx-auto px-4 md:px-0 py-6 md:py-10">
            {activeView === 'feed' ? (
              <>
                {!searchQuery && (
                  <section className="mb-12 overflow-hidden">
                    <div className="flex items-center justify-between mb-6 px-4">
                      <h2 className="text-[11px] font-black font-headline text-muted-foreground uppercase tracking-[0.2em]">Story</h2>
                      <div className="h-px flex-1 bg-border/40 mx-4" />
                    </div>
                    <ScrollArea className="w-full whitespace-nowrap">
                      <div className="flex gap-6 pb-6 px-4">
                        {communityForStories.map((u) => (
                          <div key={u.id} className="flex flex-col items-center gap-3 group cursor-pointer" onClick={() => handleStartChat(u)}>
                            <div className="p-[3px] rounded-full bg-gradient-to-tr from-accent via-primary to-accent animate-gradient shadow-lg">
                              <Avatar className="h-16 w-16 md:h-20 md:w-20 ring-4 ring-background transition-all group-hover:scale-105 group-active:scale-95">
                                <AvatarImage src={u.profilePictureUrl || `https://picsum.photos/seed/${u.id}/120/120`} />
                                <AvatarFallback className="bg-primary/5 text-primary text-xl font-black">{u.displayName?.[0]?.toUpperCase()}</AvatarFallback>
                              </Avatar>
                            </div>
                            <span className="text-xs font-bold text-foreground/80 group-hover:text-primary transition-colors">{u.displayName?.split(' ')[0]}</span>
                          </div>
                        ))}
                      </div>
                      <ScrollBar orientation="horizontal" className="hidden" />
                    </ScrollArea>
                  </section>
                )}
                <section className="px-1 md:px-0">
                  <div className="flex items-center justify-between mb-10 px-4">
                    <h2 className="text-3xl md:text-4xl font-black font-headline tracking-tighter text-foreground">Latest Updates</h2>
                    <Button variant="outline" size="sm" className="rounded-full gap-2 h-10 px-5 cursor-pointer hover:bg-muted font-bold">
                      <Filter className="h-4 w-4" />
                      <span className="text-xs">RECENT</span>
                    </Button>
                  </div>
                  <div className="space-y-10">
                    {filteredMessages.map((msg) => (
                      <MessageBubble 
                        key={msg.id} 
                        message={msg} 
                        isOwn={msg.senderId === user.uid} 
                        isFriend={allConnectionUids.has(msg.senderId)}
                        onChatDirect={() => {
                          const targetUser = users.find(u => u.id === msg.senderId);
                          if (targetUser) handleStartChat(targetUser);
                        }}
                      />
                    ))}
                  </div>
                </section>
              </>
            ) : (
              <section className="px-4 md:px-0">
                <h2 className="text-4xl font-black font-headline tracking-tighter mb-10 text-foreground">Chat List</h2>
                <div className="grid grid-cols-1 gap-4">
                  {chatListUsers.length === 0 ? (
                    <div className="py-40 text-center opacity-40">
                      <UserIcon className="h-16 w-16 mx-auto mb-6" />
                      <p className="text-lg font-bold">No friends yet.</p>
                      <Button variant="link" className="mt-2 text-primary text-base cursor-pointer" onClick={() => setActiveView('feed')}>Browse community to make friends</Button>
                    </div>
                  ) : (
                    chatListUsers.map((u) => (
                      <div key={u.id} className="bg-card p-5 rounded-[2rem] border border-border/40 flex items-center justify-between hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group animate-in slide-in-from-right-4" onClick={() => handleStartChat(u)}>
                        <div className="flex items-center gap-5">
                          <Avatar className="h-14 w-14 ring-4 ring-primary/5">
                            <AvatarImage src={u.profilePictureUrl || `https://picsum.photos/seed/${u.id}/100/100`} />
                            <AvatarFallback className="font-bold">{u.displayName?.[0]}</AvatarFallback>
                          </Avatar>
                          <div>
                            <h3 className="font-black group-hover:text-primary transition-colors text-lg">{u.displayName}</h3>
                            <p className="text-xs text-muted-foreground font-medium">Friend</p>
                          </div>
                        </div>
                        <Button variant="ghost" size="icon" className="rounded-full bg-primary/5 text-primary h-12 w-12 cursor-pointer group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                          <MessageSquare className="h-6 w-6" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </section>
            )}
          </main>

          <nav className="fixed bottom-0 left-0 right-0 h-20 md:h-24 bg-background/80 border-t border-border/20 backdrop-blur-2xl flex items-center justify-around z-50 px-6 pb-2">
            <Button variant="ghost" size="icon" className={cn("rounded-full h-14 w-14 cursor-pointer transition-all active:scale-75", activeView === 'feed' ? "text-primary scale-110" : "text-muted-foreground")} onClick={() => setActiveView('feed')}>
              <Home className="h-8 w-8" />
            </Button>
            <Button variant="ghost" size="icon" className={cn("rounded-full h-14 w-14 cursor-pointer transition-all active:scale-75", activeView === 'chat-list' ? "text-primary scale-110" : "text-muted-foreground")} onClick={() => setActiveView('chat-list')}>
              <MessageSquare className="h-8 w-8" />
            </Button>
            <div className="relative -top-10 scale-125 shadow-2xl shadow-primary/40 rounded-full">
              <MessageInput />
            </div>
            <Button variant="ghost" size="icon" className={cn("rounded-full h-14 w-14 cursor-pointer transition-all active:scale-75", activeView === 'notifications' ? "text-primary scale-110" : "text-muted-foreground")} onClick={() => setActiveView('notifications')}>
              <Bell className="h-8 w-8" />
            </Button>
            <div className="h-12 w-12 rounded-full overflow-hidden ring-4 ring-primary/20 cursor-pointer hover:ring-primary transition-all active:scale-75" onClick={() => setActiveView('notifications')}>
              <Avatar className="h-full w-full">
                <AvatarImage src={user.photoURL || `https://picsum.photos/seed/${user.uid}/100/100`} />
                <AvatarFallback className="font-bold">{user.displayName?.[0]}</AvatarFallback>
              </Avatar>
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
