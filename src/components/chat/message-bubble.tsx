
"use client";

import { useState } from 'react';
import { format } from 'date-fns';
import Image from 'next/image';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoreHorizontal, Heart, MessageCircle, Share2, UserPlus, Star, MessageSquare, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { 
  useFirestore, 
  useUser, 
  useCollection, 
  useMemoFirebase,
  setDocumentNonBlocking,
  deleteDocumentNonBlocking,
  addDocumentNonBlocking,
  errorEmitter,
  FirestorePermissionError
} from '@/firebase';
import { collection, doc, serverTimestamp, query, orderBy, where, addDoc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

interface Message {
  id: string;
  text?: string;
  imageUrl?: string;
  senderName: string;
  senderId: string;
  timestamp: any;
}

export function MessageBubble({ message, isOwn, isFriend, onChatDirect }: { message: Message, isOwn: boolean, isFriend?: boolean, onChatDirect?: () => void }) {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [commentText, setCommentText] = useState('');
  const [specialMsgText, setSpecialMsgText] = useState('');
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [isSpecialOpen, setIsSpecialOpen] = useState(false);
  const [isSpecialListOpen, setIsSpecialListOpen] = useState(false);

  // Subcollection data
  const likesQuery = useMemoFirebase(() => {
    if (!firestore || !message.id) return null;
    return collection(firestore, 'messages', message.id, 'likes');
  }, [firestore, message.id]);

  const commentsQuery = useMemoFirebase(() => {
    if (!firestore || !message.id) return null;
    return query(collection(firestore, 'messages', message.id, 'comments'), orderBy('createdAt', 'asc'));
  }, [firestore, message.id]);

  const specialRequestsQuery = useMemoFirebase(() => {
    if (!firestore || !message.id) return null;
    return query(collection(firestore, 'messages', message.id, 'specialRequests'), where('status', '==', 'accepted'));
  }, [firestore, message.id]);

  const { data: likesData } = useCollection(likesQuery);
  const { data: commentsData } = useCollection(commentsQuery);
  const { data: specialData } = useCollection(specialRequestsQuery);

  const likes = likesData || [];
  const comments = commentsData || [];
  const specialMessages = specialData || [];

  const isLiked = likes.some(l => l.id === user?.uid);
  const hasSpecial = specialMessages.length > 0;
  const date = message.timestamp?.toDate ? message.timestamp.toDate() : new Date();

  const handleLike = () => {
    if (!user || !firestore || !message.id) return;
    const likeRef = doc(firestore, 'messages', message.id, 'likes', user.uid);
    isLiked ? deleteDocumentNonBlocking(likeRef) : setDocumentNonBlocking(likeRef, { userId: user.uid, createdAt: serverTimestamp() }, { merge: true });
  };

  const handlePostComment = () => {
    if (!user || !commentText.trim() || !firestore || !message.id) return;
    addDocumentNonBlocking(collection(firestore, 'messages', message.id, 'comments'), {
      senderId: user.uid,
      senderName: user.displayName || 'Anonymous',
      text: commentText.trim(),
      createdAt: serverTimestamp()
    });
    setCommentText('');
  };

  const handleAddFriend = () => {
    if (!user || !firestore || isOwn || isFriend) return;
    
    const friendshipId = [user.uid, message.senderId].sort().join('_');
    const friendshipRef = doc(firestore, 'friendships', friendshipId);
    
    setDocumentNonBlocking(friendshipRef, {
      uids: [user.uid, message.senderId],
      status: 'pending',
      createdAt: serverTimestamp(),
      initiatedBy: user.uid
    }, { merge: true });

    const notifRef = collection(firestore, 'users', message.senderId, 'notifications');
    addDocumentNonBlocking(notifRef, {
      type: 'friend_request',
      fromId: user.uid,
      fromName: user.displayName || 'Someone',
      createdAt: serverTimestamp()
    });
    
    toast({ title: "Friend Request Sent", description: `You sent a request to ${message.senderName}.` });
  };

  const handleSendSpecial = () => {
    if (!user || !firestore || !specialMsgText.trim() || isOwn) return;
    
    const requestRef = collection(firestore, 'messages', message.id, 'specialRequests');
    addDoc(requestRef, {
      senderId: user.uid,
      senderName: user.displayName || 'Anonymous',
      text: specialMsgText.trim(),
      status: 'pending',
      createdAt: serverTimestamp()
    }).then((docRef) => {
      const notifRef = collection(firestore, 'users', message.senderId, 'notifications');
      addDocumentNonBlocking(notifRef, {
        type: 'special_message',
        fromId: user.uid,
        fromName: user.displayName || 'Anonymous',
        messageId: message.id,
        requestId: docRef.id,
        text: specialMsgText.trim(),
        createdAt: serverTimestamp()
      });
    }).catch(async (err) => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: `messages/${message.id}/specialRequests`,
        operation: 'create',
      }));
    });

    setIsSpecialOpen(false);
    setSpecialMsgText('');
    toast({ title: "Request Sent", description: "Your special message is waiting for approval." });
  };

  return (
    <div className="bg-card rounded-[2.5rem] shadow-sm border border-border/40 overflow-hidden transition-all hover:shadow-2xl hover:border-primary/20 animate-in fade-in zoom-in-95 duration-500">
      <div className="p-5 md:p-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Avatar className="h-12 w-12 ring-2 ring-primary/10 cursor-pointer transition-transform hover:scale-110 active:scale-90" onClick={onChatDirect}>
            <AvatarImage src={`https://picsum.photos/seed/${message.senderId}/120/120`} />
            <AvatarFallback className="font-black text-lg">{message.senderName?.[0] || 'U'}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-base font-black leading-none cursor-pointer hover:text-primary transition-colors" onClick={onChatDirect}>{message.senderName}</span>
              {isOwn && <span className="bg-primary/10 text-primary text-[10px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider">YOU</span>}
              {hasSpecial && <Star className="h-4 w-4 text-accent fill-accent animate-pulse" />}
            </div>
            <span className="text-[11px] text-muted-foreground font-medium uppercase tracking-widest mt-1.5">{format(date, 'd MMM, h:mm a')}</span>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-10 w-10 text-muted-foreground rounded-full cursor-pointer hover:bg-muted transition-colors">
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-[1.5rem] p-3 w-56 shadow-2xl border-border/40">
            {!isOwn && (
              <>
                <DropdownMenuItem className="rounded-xl py-4 cursor-pointer gap-4 focus:bg-primary focus:text-primary-foreground group" onClick={onChatDirect}>
                  <MessageSquare className="h-5 w-5 text-primary group-focus:text-white" />
                  <span className="font-bold text-sm">Direct Message</span>
                </DropdownMenuItem>
                {!isFriend && (
                  <DropdownMenuItem className="rounded-xl py-4 cursor-pointer gap-4 focus:bg-primary focus:text-primary-foreground group" onClick={handleAddFriend}>
                    <UserPlus className="h-5 w-5 text-primary group-focus:text-white" />
                    <span className="font-bold text-sm">Follow Member</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="rounded-xl py-4 cursor-pointer gap-4 focus:bg-accent focus:text-accent-foreground group" onClick={() => setIsSpecialOpen(true)}>
                  <Star className="h-5 w-5 text-accent group-focus:text-accent-foreground" />
                  <span className="font-bold text-sm">Send Special</span>
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem className="rounded-xl py-4 cursor-pointer gap-4 focus:bg-primary focus:text-primary-foreground group" onClick={() => toast({ title: "Feature coming soon", description: "Sharing is not yet available." })}>
              <Share2 className="h-5 w-5 text-muted-foreground group-focus:text-white" />
              <span className="font-bold text-sm">Share Update</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="px-5 md:px-8 pb-4">
        {message.text && <p className="text-base md:text-lg leading-relaxed text-foreground/90 whitespace-pre-wrap mb-6 font-medium">{message.text}</p>}
        {message.imageUrl && (
          <div className="relative rounded-[2rem] overflow-hidden mb-6 aspect-video bg-muted group cursor-pointer" onClick={() => toast({ title: "Image Gallery", description: "Zooming coming soon!" })}>
            <Image src={message.imageUrl} alt="Update Image" fill className="object-cover transition-transform duration-700 group-hover:scale-105" unoptimized />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
          </div>
        )}
      </div>

      <div className="px-5 md:px-8 py-4 md:py-6 flex items-center justify-between border-t border-border/20 bg-muted/5">
        <div className="flex items-center gap-6 md:gap-8">
          <button onClick={handleLike} className={cn("flex items-center gap-2.5 transition-all active:scale-75 cursor-pointer group", isLiked ? "text-primary" : "text-muted-foreground hover:text-primary")}>
            <Heart className={cn("h-5 w-5 transition-transform group-hover:scale-125", isLiked && "fill-current")} />
            <span className="text-sm font-black">{likes.length}</span>
          </button>
          
          <Dialog open={isCommentsOpen} onOpenChange={setIsCommentsOpen}>
            <DialogTrigger asChild>
              <button className="flex items-center gap-2.5 text-muted-foreground hover:text-primary group cursor-pointer transition-all active:scale-75">
                <MessageCircle className="h-5 w-5 transition-transform group-hover:scale-125" />
                <span className="text-sm font-black">{comments.length}</span>
              </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px] h-[75vh] flex flex-col p-0 rounded-[3rem] border-none shadow-2xl">
              <DialogHeader className="p-8 border-b bg-muted/20"><DialogTitle className="text-2xl font-black font-headline text-center">Responses</DialogTitle></DialogHeader>
              <ScrollArea className="flex-1 p-8">
                <div className="space-y-8">
                  {comments.length === 0 ? (
                    <div className="text-center py-20 opacity-30">
                      <MessageCircle className="h-16 w-16 mx-auto mb-4" />
                      <p className="font-bold">Be the first to respond.</p>
                    </div>
                  ) : (
                    comments.map((comment) => (
                      <div key={comment.id} className="flex gap-4 animate-in slide-in-from-bottom-2">
                        <Avatar className="h-10 w-10 shrink-0"><AvatarImage src={`https://picsum.photos/seed/${comment.senderId}/80/80`} /><AvatarFallback>{comment.senderName?.[0]}</AvatarFallback></Avatar>
                        <div className="flex-1">
                          <div className="bg-muted/40 p-4 rounded-3xl rounded-tl-none">
                            <p className="text-xs font-black mb-1 text-primary uppercase tracking-widest">{comment.senderName}</p>
                            <p className="text-sm font-medium leading-relaxed">{comment.text}</p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
              <div className="p-8 border-t flex gap-3 bg-background">
                <Input placeholder="Type a response..." value={commentText} onChange={(e) => setCommentText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handlePostComment()} className="rounded-full h-14 px-6 border-none bg-muted/50" />
                <Button size="icon" className="rounded-full h-14 w-14 shrink-0 shadow-lg cursor-pointer active:scale-90" onClick={handlePostComment} disabled={!commentText.trim()}><Send className="h-5 w-5" /></Button>
              </div>
            </DialogContent>
          </Dialog>

          {hasSpecial && (
            <button 
              onClick={() => setIsSpecialListOpen(true)}
              className="flex items-center gap-2 text-accent animate-pulse cursor-pointer hover:opacity-80 transition-all active:scale-90"
            >
              <Star className="h-5 w-5 fill-current" />
              <span className="text-[11px] font-black uppercase tracking-[0.2em]">{specialMessages.length} SPECIALS</span>
            </button>
          )}
        </div>
      </div>

      <Dialog open={isSpecialOpen} onOpenChange={setIsSpecialOpen}>
        <DialogContent className="rounded-[2.5rem] max-w-sm p-8 border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3 text-2xl font-black"><Star className="h-7 w-7 text-accent" /> Special Note</DialogTitle>
          </DialogHeader>
          <div className="py-6 space-y-4">
            <Textarea placeholder="Share something special with the creator..." value={specialMsgText} onChange={(e) => setSpecialMsgText(e.target.value)} className="min-h-[140px] rounded-[1.5rem] border-muted bg-muted/30 p-5 focus-visible:ring-accent/20" />
            <div className="bg-accent/5 p-4 rounded-2xl border border-accent/10 flex items-start gap-3">
              <Star className="h-4 w-4 text-accent shrink-0 mt-1" />
              <p className="text-[11px] text-accent font-bold uppercase tracking-wider leading-relaxed">Accepted special notes are highlighted publicly on the post.</p>
            </div>
          </div>
          <DialogFooter>
            <Button className="w-full rounded-2xl bg-accent text-accent-foreground font-black h-14 text-base cursor-pointer shadow-xl shadow-accent/30 active:scale-95 transition-transform" onClick={handleSendSpecial} disabled={!specialMsgText.trim()}>SEND REQUEST</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isSpecialListOpen} onOpenChange={setIsSpecialListOpen}>
        <DialogContent className="rounded-[3rem] max-w-md p-0 border-none shadow-2xl overflow-hidden">
          <DialogHeader className="p-8 bg-accent/10 border-b border-accent/20">
            <DialogTitle className="flex items-center gap-3 text-2xl font-black text-accent"><Star className="h-8 w-8 fill-accent" /> Special Highlights</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh] p-8">
            <div className="space-y-6">
              {specialMessages.map((sm) => (
                <div key={sm.id} className="bg-accent/5 border-l-4 border-accent p-6 rounded-r-3xl animate-in slide-in-from-left-4 duration-500 shadow-sm">
                  <div className="flex items-center gap-3 mb-3">
                    <Avatar className="h-8 w-8 ring-2 ring-accent/20"><AvatarImage src={`https://picsum.photos/seed/${sm.senderId}/80/80`} /><AvatarFallback>{sm.senderName?.[0]}</AvatarFallback></Avatar>
                    <span className="text-[11px] font-black text-accent uppercase tracking-widest">{sm.senderName}</span>
                  </div>
                  <p className="text-base font-bold italic text-foreground/90 leading-relaxed">"{sm.text}"</p>
                </div>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
