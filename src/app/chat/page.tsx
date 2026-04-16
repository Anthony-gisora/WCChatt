
"use client";

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, useFirestore, useMemoFirebase, useCollection, setDocumentNonBlocking, addDocumentNonBlocking, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, query, orderBy, limit, doc, serverTimestamp, addDoc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { LogOut, MessageSquare, Bell, Search, Home, User as UserIcon, Plus, Filter, X, ArrowLeft, Send } from 'lucide-react';
import { MessageBubble } from '@/components/chat/message-bubble';
import { MessageInput } from '@/components/chat/message-input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type View = 'feed' | 'chat-list' | 'direct-chat';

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

  const { data: messagesData } = useCollection(messagesQuery);
  const { data: usersData } = useCollection(usersQuery);
  
  const messages = messagesData || [];
  const users = usersData || [];

  // Sort and filter users for chat list
  const chatListUsers = useMemo(() => {
    if (!user) return [];
    const list = users.filter(u => u.id !== user.uid);
    if (!searchQuery) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(u => u.displayName?.toLowerCase().includes(q));
  }, [users, user, searchQuery]);

  // Real-time filtering for feed
  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const q = searchQuery.toLowerCase();
    return messages.filter(msg => 
      (msg.text?.toLowerCase().includes(q)) || 
      (msg.senderName?.toLowerCase().includes(q))
    );
  }, [messages, searchQuery]);

  // Helper for Direct Messages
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

    const chatsRef = collection(firestore, 'chats', activeChatId, 'messages');
    addDoc(chatsRef, msgData).catch(async () => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: `chats/${activeChatId}/messages`,
        operation: 'create',
        requestResourceData: msgData,
      }));
    });

    setDmText('');
  };

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  if (loading || !user) return null;

  return (activeView === 'direct-chat' && selectedChatUser) ? (
    // Direct Chat View
    <div className="flex flex-col h-screen bg-background">
      <header className="h-20 bg-background/80 backdrop-blur-md px-4 flex items-center justify-between sticky top-0 z-50 border-b border-border/40">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setActiveView('chat-list')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <Avatar className="h-10 w-10 ring-2 ring-primary/10">
            <AvatarImage src={selectedChatUser.profilePictureUrl || `https://picsum.photos/seed/${selectedChatUser.id}/100/100`} />
            <AvatarFallback>{selectedChatUser.displayName?.[0]}</AvatarFallback>
          </Avatar>
          <div>
            <h2 className="text-sm font-bold tracking-tight">{selectedChatUser.displayName}</h2>
            <p className="text-[10px] text-primary font-bold uppercase tracking-widest">Active Chat</p>
          </div>
        </div>
      </header>

      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4">
          {dmList.map((msg) => (
            <div 
              key={msg.id} 
              className={cn(
                "flex flex-col max-w-[80%]",
                msg.senderId === user.uid ? "ml-auto items-end" : "mr-auto items-start"
              )}
            >
              <div 
                className={cn(
                  "p-3 rounded-2xl text-sm shadow-sm",
                  msg.senderId === user.uid 
                    ? "bg-primary text-primary-foreground rounded-tr-none" 
                    : "bg-muted text-foreground rounded-tl-none"
                )}
              >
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
          <Input 
            placeholder="Type a message..." 
            className="rounded-2xl bg-muted/50 border-none h-12"
            value={dmText}
            onChange={(e) => setDmText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendDM()}
          />
          <Button 
            size="icon" 
            className="rounded-full h-12 w-12 shrink-0 shadow-lg shadow-primary/20"
            disabled={!dmText.trim()}
            onClick={handleSendDM}
          >
            <Send className="h-5 w-5" />
          </Button>
        </div>
      </div>
    </div>
  ) : (
    // Main View (Feed or User List)
    <div className="min-h-screen flex flex-col bg-background pb-20">
      <header className="h-20 bg-background/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-50 border-b border-border/40">
        {!isSearching ? (
          <>
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10 ring-2 ring-primary/20">
                <AvatarImage src={user.photoURL || `https://picsum.photos/seed/${user.uid}/100/100`} />
                <AvatarFallback className="bg-primary/10 text-primary font-bold">
                  {user.displayName?.[0]?.toUpperCase() || 'U'}
                </AvatarFallback>
              </Avatar>
              <div>
                <h1 className="text-xl font-extrabold font-headline text-primary tracking-tight">WCChatt</h1>
                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-widest">
                  {activeView === 'feed' ? 'Updates Feed' : 'Direct Messages'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button 
                variant="ghost" 
                size="icon" 
                className="rounded-full hover:bg-muted"
                onClick={() => setIsSearching(true)}
              >
                <Search className="h-5 w-5" />
              </Button>
              <Button variant="ghost" size="icon" className="rounded-full hover:bg-muted">
                <Bell className="h-5 w-5" />
              </Button>
              <Button variant="ghost" size="icon" onClick={() => auth.signOut()} className="rounded-full text-destructive hover:bg-destructive/10">
                <LogOut className="h-5 w-5" />
              </Button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                autoFocus
                placeholder={activeView === 'feed' ? "Search updates..." : "Search members..."} 
                className="w-full pl-10 h-11 bg-muted/50 border-none rounded-2xl focus-visible:ring-primary/20"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Button 
              variant="ghost" 
              size="icon" 
              className="rounded-full shrink-0"
              onClick={() => {
                setIsSearching(false);
                setSearchQuery('');
              }}
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-8">
        {activeView === 'feed' ? (
          <>
            {/* Community Members Section */}
            {!searchQuery && (
              <section className="mb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex items-center justify-between mb-5 px-2">
                  <h2 className="text-lg font-bold font-headline tracking-tight">Community Members</h2>
                  <span className="bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {users.length} Active
                  </span>
                </div>
                <ScrollArea className="w-full whitespace-nowrap">
                  <div className="flex gap-5 pb-4 px-2">
                    <div className="flex flex-col items-center gap-2" onClick={() => setActiveView('chat-list')}>
                      <div className="h-16 w-16 rounded-full border-2 border-dashed border-primary/30 flex items-center justify-center bg-primary/5 cursor-pointer hover:bg-primary/10 transition-all active:scale-95 group">
                        <Plus className="h-6 w-6 text-primary group-hover:rotate-90 transition-transform" />
                      </div>
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Start DM</span>
                    </div>
                    
                    {users.map((u) => (
                      <div 
                        key={u.id} 
                        className="flex flex-col items-center gap-2 group cursor-pointer"
                        onClick={() => {
                          if (u.id === user.uid) return;
                          setSelectedChatUser(u);
                          setActiveView('direct-chat');
                        }}
                      >
                        <div className="p-0.5 rounded-full ring-2 ring-primary/20 ring-offset-2 ring-offset-background transition-all group-hover:scale-105 group-hover:ring-primary">
                          <Avatar className="h-14 w-14 border-2 border-background">
                            <AvatarImage src={u.profilePictureUrl || `https://picsum.photos/seed/${u.id}/100/100`} />
                            <AvatarFallback className="bg-primary/10 text-primary font-bold">
                              {u.displayName?.[0]?.toUpperCase() || 'U'}
                            </AvatarFallback>
                          </Avatar>
                        </div>
                        <span className="text-[10px] font-bold truncate w-16 text-center text-foreground/80 group-hover:text-primary transition-colors">
                          {u.id === user.uid ? 'You' : (u.displayName?.split(' ')[0] || 'Member')}
                        </span>
                      </div>
                    ))}
                  </div>
                  <ScrollBar orientation="horizontal" className="hidden" />
                </ScrollArea>
              </section>
            )}

            {/* Updates Feed Section */}
            <section className="px-2">
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-black font-headline tracking-tighter">
                  {searchQuery ? 'Search Results' : 'Updates'}
                </h2>
                <Button variant="outline" size="sm" className="rounded-full gap-2 h-9 px-4 border-border/60 hover:bg-primary/5 hover:text-primary transition-all">
                  <Filter className="h-3.5 w-3.5" />
                  <span className="text-xs font-bold uppercase tracking-wider">Latest</span>
                </Button>
              </div>

              <div className="space-y-8">
                {filteredMessages.length === 0 ? (
                  <div className="py-32 text-center">
                    <MessageSquare className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                    <h3 className="text-xl font-bold mb-2">No updates found</h3>
                    <p className="text-sm text-muted-foreground">Try a different search or post something new!</p>
                  </div>
                ) : (
                  filteredMessages.map((msg) => (
                    <div key={msg.id} className="animate-in fade-in slide-in-from-bottom-6 duration-700">
                      <MessageBubble message={msg} isOwn={msg.senderId === user.uid} />
                    </div>
                  ))
                )}
              </div>
            </section>
          </>
        ) : (
          // Chat List View
          <section className="px-2 animate-in fade-in slide-in-from-left-4 duration-500">
            <h2 className="text-3xl font-black font-headline tracking-tighter mb-8">Community Members</h2>
            <div className="space-y-4">
              {chatListUsers.length === 0 ? (
                <div className="py-32 text-center opacity-40">
                  <UserIcon className="h-12 w-12 mx-auto mb-4" />
                  <p className="text-sm font-medium">No members found matching your search.</p>
                </div>
              ) : (
                chatListUsers.map((u) => (
                  <div 
                    key={u.id} 
                    className="bg-card p-4 rounded-3xl border border-border/40 flex items-center justify-between hover:shadow-md transition-all cursor-pointer group active:scale-[0.98]"
                    onClick={() => {
                      setSelectedChatUser(u);
                      setActiveView('direct-chat');
                    }}
                  >
                    <div className="flex items-center gap-4">
                      <Avatar className="h-12 w-12 ring-2 ring-primary/5">
                        <AvatarImage src={u.profilePictureUrl || `https://picsum.photos/seed/${u.id}/100/100`} />
                        <AvatarFallback>{u.displayName?.[0]}</AvatarFallback>
                      </Avatar>
                      <div>
                        <h3 className="font-bold text-md group-hover:text-primary transition-colors">{u.displayName}</h3>
                        <p className="text-xs text-muted-foreground">Joined {u.createdAt?.toDate ? format(u.createdAt.toDate(), 'MMM yyyy') : 'Recently'}</p>
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-full bg-primary/5 text-primary">
                      <MessageSquare className="h-5 w-5" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </main>

      {/* Persistent Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 h-20 bg-background/95 border-t border-border/40 backdrop-blur-xl flex items-center justify-around z-50 px-8 pb-4">
        <Button 
          variant="ghost" 
          size="icon" 
          className={cn(
            "rounded-full flex flex-col items-center gap-1 h-12 w-12 transition-transform active:scale-90",
            activeView === 'feed' ? "text-primary" : "text-muted-foreground hover:bg-muted"
          )}
          onClick={() => setActiveView('feed')}
        >
          <Home className="h-7 w-7" />
        </Button>
        <Button 
          variant="ghost" 
          size="icon" 
          className={cn(
            "rounded-full flex flex-col items-center gap-1 h-12 w-12 transition-transform active:scale-90",
            activeView === 'chat-list' ? "text-primary" : "text-muted-foreground hover:bg-muted"
          )}
          onClick={() => setActiveView('chat-list')}
        >
          <MessageSquare className="h-7 w-7" />
        </Button>
        <div className="relative -top-10 scale-110">
          <MessageInput />
        </div>
        <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground flex flex-col items-center gap-1 hover:bg-muted h-12 w-12 transition-transform active:scale-90">
          <Bell className="h-7 w-7" />
        </Button>
        <Button 
          variant="ghost" 
          size="icon" 
          className="rounded-full h-10 w-10 p-0 ring-2 ring-primary/20 transition-all active:scale-90 overflow-hidden"
          onClick={() => {
            // Potential Profile View
          }}
        >
          <Avatar className="h-full w-full">
            <AvatarImage src={user.photoURL || `https://picsum.photos/seed/${user.uid}/100/100`} />
            <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
          </Avatar>
        </Button>
      </nav>
    </div>
  );
}
