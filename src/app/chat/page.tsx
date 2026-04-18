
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
import { LogOut, MessageSquare, Bell, Search, Home, User as UserIcon, X, ArrowLeft, Send } from 'lucide-react';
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

  const messagesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'messages'), orderBy('timestamp', 'desc'), limit(50));
  }, [firestore]);

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'), limit(100));
  }, [firestore]);

  const friendshipsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'friendships'), where('uids', 'array-contains', user.uid));
  }, [firestore, user]);

  const notificationsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'users', user.uid, 'notifications'), orderBy('createdAt', 'desc'), limit(20));
  }, [firestore, user]);

  const { data: messagesData } = useCollection(messagesQuery);
  const { data: usersData } = useCollection(usersQuery);
  const { data: friendshipsData } = useCollection(friendshipsQuery);
  const { data: notificationsData } = useCollection(notificationsQuery);
  
  const messages = messagesData || [];
  const users = usersData || [];
  const friendships = friendshipsData || [];
  const notifications = notificationsData || [];

  // Track any connection (pending or accepted) to hide "Add Friend" button
  const allConnectionUids = useMemo(() => {
    if (!user) return new Set<string>();
    const ids = new Set<string>();
    friendships.forEach(f => {
      const otherId = f.uids.find((id: string) => id !== user.uid);
      if (otherId) ids.add(otherId);
    });
    return ids;
  }, [friendships, user]);

  // Track only accepted friendships for the Chat List
  const mutualFriendUids = useMemo(() => {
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

  const chatListUsers = useMemo(() => {
    if (!user || !users) return [];
    // Display all community members if searching, otherwise only mutual friends
    const list = users.filter(u => u.id !== user.uid && mutualFriendUids.has(u.id));
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return users.filter(u => u.id !== user.uid && u.displayName?.toLowerCase().includes(q));
  }, [users, searchQuery, user, mutualFriendUids]);

  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const q = searchQuery.toLowerCase();
    return messages.filter(msg => 
      (msg.text?.toLowerCase().includes(q)) || 
      (msg.senderName?.toLowerCase().includes(q))
    );
  }, [messages, searchQuery]);

  const getChatId = (uid1: string, uid2: string) => [uid1, uid2].sort().join('_');

  const activeChatId = useMemo(() => {
    if (!user || !selectedChatUser) return null;
    return getChatId(user.uid, selectedChatUser.id);
  }, [user, selectedChatUser]);

  const dmQuery = useMemoFirebase(() => {
    if (!firestore || !activeChatId) return null;
    return query(collection(firestore, 'chats', activeChatId, 'messages'), orderBy('createdAt', 'asc'), limit(50));
  }, [firestore, activeChatId]);

  const { data: dmData } = useCollection(dmQuery);
  const dmList = dmData || [];

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollIntoView({ behavior: 'smooth' });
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
    if (!loading && !user) router.push('/');
  }, [user, loading, router]);

  if (loading || !user) return null;

  return (
    <div className="min-h-screen flex flex-col bg-background selection:bg-primary/20">
      {activeView === 'direct-chat' && selectedChatUser ? (
        <div className="flex flex-col h-screen bg-background animate-in slide-in-from-right-4">
          <header className="h-20 bg-background/80 backdrop-blur-md px-4 flex items-center justify-between sticky top-0 z-50 border-b border-border/40">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" className="rounded-full cursor-pointer" onClick={() => setActiveView('chat-list')}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <Avatar className="h-10 w-10 ring-2 ring-primary/10">
                <AvatarImage src={`https://picsum.photos/seed/${selectedChatUser.id}/100/100`} />
                <AvatarFallback>{selectedChatUser.displayName?.[0]}</AvatarFallback>
              </Avatar>
              <h2 className="text-sm font-bold tracking-tight text-foreground">{selectedChatUser.displayName}</h2>
            </div>
          </header>
          <ScrollArea className="flex-1 px-4 py-6">
            <div className="max-w-3xl mx-auto space-y-4">
              {dmList.length === 0 && (
                <div className="py-20 text-center opacity-40">
                  <MessageSquare className="h-12 w-12 mx-auto mb-4" />
                  <p>Start your private conversation with {selectedChatUser.displayName}</p>
                </div>
              )}
              {dmList.map((msg, idx) => (
                <div key={msg.id} className={cn("flex flex-col max-w-[85%] animate-in slide-in-from-bottom-1", msg.senderId === user.uid ? "ml-auto items-end" : "mr-auto items-start")}>
                  <div className={cn("p-4 rounded-2xl text-sm shadow-sm", msg.senderId === user.uid ? "bg-primary text-primary-foreground rounded-tr-none" : "bg-card border border-border/40 text-foreground rounded-tl-none")}>
                    {msg.text}
                  </div>
                  <span className="text-[10px] text-muted-foreground mt-1 px-1">
                    {msg.createdAt?.toDate ? format(msg.createdAt.toDate(), 'h:mm a') : '...'}
                  </span>
                  {idx === dmList.length - 1 && <div ref={scrollRef} />}
                </div>
              ))}
            </div>
          </ScrollArea>
          <div className="p-4 md:p-6 bg-background border-t border-border/40">
            <div className="flex gap-2 max-w-3xl mx-auto items-center">
              <Input placeholder="Message..." className="rounded-full bg-muted/40 border-none h-12 px-6" value={dmText} onChange={(e) => setDmText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSendDM()} />
              <Button size="icon" className="rounded-full h-12 w-12 shadow-lg cursor-pointer" disabled={!dmText.trim()} onClick={handleSendDM}><Send className="h-5 w-5" /></Button>
            </div>
          </div>
        </div>
      ) : activeView === 'notifications' ? (
        <div className="flex flex-col h-full bg-background animate-in slide-in-from-right-4">
          <header className="h-20 border-b flex items-center px-6 sticky top-0 bg-background z-10">
            <Button variant="ghost" size="icon" className="rounded-full mr-4 cursor-pointer" onClick={() => setActiveView('feed')}><ArrowLeft className="h-5 w-5" /></Button>
            <h2 className="text-xl font-bold font-headline">Notifications</h2>
          </header>
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-4 max-w-xl mx-auto">
              {notifications.length === 0 ? (
                <div className="py-20 text-center opacity-40"><Bell className="h-10 w-10 mx-auto mb-4" /><p>Quiet for now.</p></div>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="bg-card p-4 rounded-2xl border flex items-start gap-4 shadow-sm">
                    <Avatar className="h-10 w-10"><AvatarImage src={`https://picsum.photos/seed/${n.fromId}/100/100`} /></Avatar>
                    <div className="flex-1 space-y-2">
                      <p className="text-sm"><b>{n.fromName}</b> {n.type === 'friend_request' ? 'sent a follow request.' : 'sent a special request.'}</p>
                      <div className="flex gap-2">
                        <Button size="sm" className="rounded-full cursor-pointer" onClick={() => {
                          if (n.type === 'friend_request') {
                            const friendshipId = getChatId(user.uid, n.fromId);
                            setDocumentNonBlocking(doc(firestore, 'friendships', friendshipId), { uids: [user.uid, n.fromId], status: 'accepted', createdAt: serverTimestamp() }, { merge: true });
                          } else {
                            updateDocumentNonBlocking(doc(firestore, 'messages', n.messageId, 'specialRequests', n.requestId), { status: 'accepted' });
                          }
                          deleteDocumentNonBlocking(doc(firestore, 'users', user.uid, 'notifications', n.id));
                        }}>Accept</Button>
                        <Button variant="ghost" size="sm" className="rounded-full text-destructive cursor-pointer" onClick={() => deleteDocumentNonBlocking(doc(firestore, 'users', user.uid, 'notifications', n.id))}>Dismiss</Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      ) : (
        <div className="min-h-screen flex flex-col bg-background pb-20">
          <header className="h-20 bg-background/80 backdrop-blur-md px-4 md:px-8 flex items-center justify-between sticky top-0 z-50 border-b border-border/40">
            {!isSearching ? (
              <>
                <div className="flex items-center gap-3 cursor-pointer group" onClick={resetToHome}>
                  <div className="p-2 bg-primary rounded-xl group-hover:scale-105 transition-transform"><MessageSquare className="h-6 w-6 text-primary-foreground" /></div>
                  <h1 className="text-xl font-black font-headline text-primary tracking-tighter">WCChatt</h1>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="icon" className="rounded-full cursor-pointer" onClick={() => setIsSearching(true)}><Search className="h-5 w-5" /></Button>
                  <Button variant="ghost" size="icon" className="rounded-full cursor-pointer relative" onClick={() => setActiveView('notifications')}>
                    <Bell className="h-5 w-5" />
                    {notifications.length > 0 && <span className="absolute top-2 right-2 h-2 w-2 bg-destructive rounded-full border border-background" />}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => auth.signOut()} className="rounded-full text-destructive cursor-pointer"><LogOut className="h-5 w-5" /></Button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center gap-4 animate-in slide-in-from-top-2">
                <Input autoFocus placeholder="Search people or posts..." className="w-full h-11 bg-muted/60 border-none rounded-2xl" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                <Button variant="ghost" size="icon" className="cursor-pointer" onClick={() => { setIsSearching(false); setSearchQuery(''); }}><X className="h-6 w-6" /></Button>
              </div>
            )}
          </header>

          <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-6 md:py-10">
            {activeView === 'feed' ? (
              <>
                {!searchQuery && (
                  <section className="mb-10">
                    <h2 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] mb-4 px-2">Story</h2>
                    <ScrollArea className="w-full whitespace-nowrap">
                      <div className="flex gap-4 pb-4 px-2">
                        {users.filter(u => u.id !== user.uid).map((u) => (
                          <div key={u.id} className="flex flex-col items-center gap-2 group cursor-pointer shrink-0" onClick={() => handleStartChat(u)}>
                            <div className="p-0.5 rounded-full ring-2 ring-primary/20 group-hover:ring-primary transition-all">
                              <Avatar className="h-16 w-16 ring-2 ring-background">
                                <AvatarImage src={`https://picsum.photos/seed/${u.id}/120/120`} />
                                <AvatarFallback className="font-black">{u.displayName?.[0]}</AvatarFallback>
                              </Avatar>
                            </div>
                            <span className="text-[10px] font-bold text-foreground/70 truncate w-16 text-center">{u.displayName?.split(' ')[0]}</span>
                          </div>
                        ))}
                      </div>
                      <ScrollBar orientation="horizontal" className="hidden" />
                    </ScrollArea>
                  </section>
                )}
                <div className="space-y-8">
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
              </>
            ) : (
              <section className="animate-in fade-in">
                <h2 className="text-3xl font-black font-headline mb-8">Conversations</h2>
                <div className="space-y-4">
                  {chatListUsers.length === 0 ? (
                    <div className="py-20 text-center opacity-40"><UserIcon className="h-12 w-12 mx-auto mb-4" /><p>Find some friends to start chatting!</p></div>
                  ) : (
                    chatListUsers.map((u) => (
                      <div key={u.id} className="bg-card p-4 rounded-3xl border border-border/40 flex items-center justify-between hover:shadow-md transition-all cursor-pointer" onClick={() => handleStartChat(u)}>
                        <div className="flex items-center gap-4">
                          <Avatar className="h-12 w-12"><AvatarImage src={`https://picsum.photos/seed/${u.id}/100/100`} /></Avatar>
                          <div><h3 className="font-bold">{u.displayName}</h3><p className="text-xs text-muted-foreground">Connected</p></div>
                        </div>
                        <Button variant="ghost" size="icon" className="rounded-full bg-primary/5 text-primary"><MessageSquare className="h-5 w-5" /></Button>
                      </div>
                    ))
                  )}
                </div>
              </section>
            )}
          </main>

          <nav className="fixed bottom-0 left-0 right-0 h-20 bg-background/80 border-t backdrop-blur-xl flex items-center justify-around z-50 px-6">
            <Button variant="ghost" size="icon" className={cn("rounded-full h-12 w-12 cursor-pointer", activeView === 'feed' ? "text-primary scale-110" : "text-muted-foreground")} onClick={() => setActiveView('feed')}><Home className="h-6 w-6" /></Button>
            <Button variant="ghost" size="icon" className={cn("rounded-full h-12 w-12 cursor-pointer", activeView === 'chat-list' ? "text-primary scale-110" : "text-muted-foreground")} onClick={() => setActiveView('chat-list')}><MessageSquare className="h-6 w-6" /></Button>
            <div className="relative -top-6 scale-125"><MessageInput /></div>
            <Button variant="ghost" size="icon" className={cn("rounded-full h-12 w-12 cursor-pointer", activeView === 'notifications' ? "text-primary scale-110" : "text-muted-foreground")} onClick={() => setActiveView('notifications')}><Bell className="h-6 w-6" /></Button>
            <Avatar className="h-10 w-10 ring-2 ring-primary/20 cursor-pointer hover:ring-primary transition-all" onClick={() => setActiveView('notifications')}>
              <AvatarImage src={user.photoURL || `https://picsum.photos/seed/${user.uid}/100/100`} />
              <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
            </Avatar>
          </nav>
        </div>
      )}
    </div>
  );
}
