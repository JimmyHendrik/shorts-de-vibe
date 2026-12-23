<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Aviso enviado ao e-mail ANTERIOR quando o e-mail da conta é trocado,
 * para a pessoa perceber uma troca que não reconhece. O novo endereço
 * vai mascarado: o aviso prova a troca sem entregar o endereço novo a
 * quem só tem acesso à caixa antiga.
 */
class EmailChangedNotice extends Notification
{
    public function __construct(
        public string $username,
        public string $newEmail,
    ) {}

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('O e-mail da sua conta do Vibe foi alterado')
            ->line("O e-mail da conta @{$this->username} do Vibe foi alterado para {$this->maskedNewEmail()}.")
            ->line('O novo endereço ainda precisa ser confirmado pelo link enviado a ele.')
            ->line('Se foi você, pode ignorar este aviso.')
            ->line('Se você não reconhece essa alteração, tente recuperar o acesso pela opção "Esqueci minha senha" e fale com o suporte de privacidade do Vibe o quanto antes.');
    }

    private function maskedNewEmail(): string
    {
        [$local, $domain] = array_pad(explode('@', $this->newEmail, 2), 2, '');
        $visible = mb_substr($local, 0, 1);

        return $visible.'***@'.$domain;
    }
}
